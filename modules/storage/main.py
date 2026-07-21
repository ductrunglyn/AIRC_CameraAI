import os
import socket
import warnings
from urllib.parse import urlparse

# Force FFmpeg (OpenCV backend) to use TCP for RTSP and give up after ~7s instead of
# hanging ~30s on unreachable/public cameras. Must be set before cv2.VideoCapture is
# called. Newer FFmpeg uses `timeout` (microseconds); older used `stimeout`.
os.environ.setdefault(
    "OPENCV_FFMPEG_CAPTURE_OPTIONS",
    "rtsp_transport;tcp|timeout;7000000|stimeout;7000000",
)


def probe_tcp(url, timeout=5):
    """Quick reachability check on the stream host:port.

    Returns (ok, message). Lets us fail fast with a clear reason instead of
    letting cv2.VideoCapture block for ~30s when a camera/port is unreachable.
    Only meaningful for network URLs (rtsp/http); local files/webcam indexes pass.
    """
    parsed = urlparse(str(url))
    if parsed.scheme not in ("rtsp", "rtsps", "http", "https"):
        return True, "local source"
    host = parsed.hostname
    port = parsed.port or (554 if parsed.scheme.startswith("rtsp") else 80)
    if not host:
        return True, "no host to probe"
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True, f"{host}:{port} reachable"
    except OSError as e:
        return False, f"Cannot reach {host}:{port} ({e}). Kiểm tra port-forward/NAT hoặc URL."


import requests
warnings.simplefilter("ignore")
warnings.filterwarnings(
    "ignore",
    message="SymbolDatabase.GetPrototype() is deprecated.*",
    module="google.protobuf.symbol_database"
)

import cv2
import os
import time
import queue
import threading
import json
import mediapipe as mp
from datetime import datetime, timezone
import redis
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv

from ..multi_task import config
from ..multi_task.multi_task_model_v3 import multy_task_model, load_models
from .person_data import group_unique_actions_by_person, transform_data
from .id_assignment import assign_unknown_ids

env_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../.env'))
load_dotenv(dotenv_path=env_path)

# Base URL của API Backend
NEXT_PUBLIC_API_BASE_URL = os.getenv("NEXT_PUBLIC_API_BASE_URL")

# Cấu hình Cloudinary
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
)

# Redis setup
redis_client = redis.StrictRedis(host="localhost", port=6379, db=0)

# Cấu hình chung
AUTO_CLEANUP = True
VIDEO_DIR = r"videos"
os.makedirs(VIDEO_DIR, exist_ok=True)

current_frame = None

is_recording = False
camera_id = None
connection_string = None
recording_thread = None
video_queue = queue.Queue()

# models = load_models()
try:
    model_face_person, model_face_id, class_face_id, lstm_classifier, device = load_models()
    LABELS = config.LABELS_ACTION
except Exception as e:
    print(e)

pose_detector = mp.solutions.pose.Pose(
    min_detection_confidence=0.5, min_tracking_confidence=0.5
)
mp_to_coco_map = config.MP_TO_COCO_MAP
buffer_window = []

def detect_multi_task(frame):
    try:
        out, name_f_e_list, face_boxes, name_action_list, person_boxes, person_infos = (
            multy_task_model(
                frame,
                model_face_person,
                model_face_id,
                class_face_id,
                pose_detector,
                lstm_classifier,
                LABELS,
                mp_to_coco_map,
                buffer_window,
                device,
            )
        )

        return out, person_infos
    except Exception as e:
        print(f"❌ Lỗi trong hàm detect_multi_task: {str(e)}")
        return None, None

def record_video(cap, video_queue, camera_id, duration):
    try:
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        approximate_fps = 10
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")

        index = 0

        print("🔍 Đang tải mô hình nhận diện...")
        while is_recording:
            print(f"🎥 Bắt đầu quay video {index}...")
            video_start_time_str = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
            video_start_time = datetime.utcnow().replace(tzinfo=timezone.utc)

            url = f"{NEXT_PUBLIC_API_BASE_URL}/videos"
            data = {
                "start_time": video_start_time_str,
                "end_time": video_start_time_str,
                "camera": {
                    "camera_id": camera_id
                }
            }
            headers = {
                "Content-Type": "application/json",
                # "Authorization": f"Bearer {your_access_token}"
            }
            response = requests.post(url, json=data, headers=headers)
            if response.status_code == 200:
                video_id = response.json()["data"]["_id"]
                print(f"✅ Video đã được tạo: {video_id}")
            else:
                print("Error:", response.text)

            video_path = os.path.join(VIDEO_DIR, f"segment_{index}.mp4")
            out = cv2.VideoWriter(video_path, fourcc, approximate_fps, (width, height))

            data_person_infos = []
            
            while is_recording and(
                datetime.utcnow().replace(tzinfo=timezone.utc) - video_start_time
            ).total_seconds() < duration:

                ret, frame = cap.read()
                if not ret:
                    print("⚠️ Lỗi đọc khung hình!")
                    time.sleep(0.05)
                    break
                
                frame_save, person_infos = detect_multi_task(frame)
                
                if person_infos:
                    data_person_infos.append({"image": frame_save, "person_infos": person_infos})

                _, buffer = cv2.imencode(".jpg", frame)
                frame_bytes = buffer.tobytes()

                redis_client.set("latest_frame", frame_bytes)

                out.write(frame)

            out.release()
            video_end_time = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

            video_queue.put((video_id, video_end_time, video_path, data_person_infos))

            index += 1
    except Exception as e:
        import traceback
        print("❌ LỖI trong record_video")
        traceback.print_exc()
    

def upload_video(video_queue):
    try:
        print("🚀 Bắt đầu upload video...")
        while True:
            try:
                video_id, video_end_time, video_path, data_person_infos = video_queue.get(
                    timeout=5
                )

                if video_path is None:
                    break

                try:
                    frames_with_ids = assign_unknown_ids(data_person_infos)
                    grouped_result = group_unique_actions_by_person(frames_with_ids)
                    transformed_data, person_list = transform_data(grouped_result, video_id, NEXT_PUBLIC_API_BASE_URL)

                    cloudinary_response = cloudinary.uploader.upload(video_path, resource_type="video")
                    mp4_url = cloudinary_response["secure_url"].replace("/upload/", "/upload/f_auto/")
                    
                    url = f"{NEXT_PUBLIC_API_BASE_URL}/videos/{video_id}/metadata"

                    # Dữ liệu metadata cần cập nhật
                    data = {
                        "video_url": mp4_url,
                        "person_list": person_list,
                        "end_time": video_end_time
                    }

                    # Nếu có cần token:
                    headers = {
                        "Content-Type": "application/json",
                        # "Authorization": "Bearer <your_token>"
                    }

                    response = requests.put(url, json=data, headers=headers)

                    url_person_appearance = f"{NEXT_PUBLIC_API_BASE_URL}/person-appearances/many"

                    person_appearances_response = requests.post(url_person_appearance, json=transformed_data, headers=headers)

                    print(f"✅ Upload thành công: {video_path} → {mp4_url}")

                    if AUTO_CLEANUP:
                        os.remove(video_path)
                        print(f"🧹 Xoá video: {video_path}")

                except Exception as e:
                    print(f"❌ Lỗi upload video {video_id}: {str(e)}")

                finally:
                    video_queue.task_done()
            except queue.Empty:
                continue
    except Exception as e:
        import traceback
        print("❌ LỖI trong upload_video")
        traceback.print_exc()

def start_recording(camera_id, connection_string):
    try:
        global is_recording, recording_thread, video_queue

        print(camera_id, connection_string)

        if is_recording:
            print("⚠️ A video recording is already in progress.")
            return "already_running"

        if not camera_id or not connection_string:
            print("❌ Missing camera information: 'camera_id' or 'connection_string'.")
            return "failed"

        print("🚀 Starting video recording...")

        # Clear any stale frame from a previous session so the UI never shows an
        # old/frozen video when the new camera fails to open.
        try:
            redis_client.delete("latest_frame")
        except Exception as e:
            print(f"⚠️ Could not clear latest_frame: {e}")

        try:
            connection_value = int(connection_string)
        except ValueError:
            connection_value = connection_string

        # Fail fast if the RTSP host:port is unreachable (avoids ~30s hang).
        if isinstance(connection_value, str):
            reachable, reason = probe_tcp(connection_value, timeout=5)
            if not reachable:
                print(f"❌ {reason}")
                return "failed"

        try:
            cap = cv2.VideoCapture(connection_value, cv2.CAP_FFMPEG)
        except Exception as e:
            print(f"❌ VideoCapture error: {e}")
            return "failed"

        if not cap.isOpened():
            print("❌ Failed to open the camera source.")
            cap.release()
            return "failed"
        print("✅ Camera opened successfully.")

        is_recording = True

        # Bắt đầu thread upload
        upload_thread = threading.Thread(
            target=upload_video, args=(video_queue,), daemon=True
        )
        upload_thread.start()

        # Bắt đầu thread quay video
        recording_thread = threading.Thread(
            target=record_video,
            args=(cap, video_queue, camera_id, 10),
            daemon=True
        )
        recording_thread.start()
        return "started"
    except Exception as e:
        import traceback
        print("❌ LỖI trong start_recording")
        traceback.print_exc()
        return "failed"

def stop_recording():
    global is_recording, recording_thread

    if not is_recording:
        print("⚠️ No recording is currently running.")
        return False

    print("🛑 Stopping video recording...")
    is_recording = False  # Signal the recording loop to stop

    # Wait for the recording thread to finish (up to 5 seconds)
    if recording_thread and recording_thread.is_alive():
        recording_thread.join(timeout=5)

    print("✅ Recording stopped.")
    return True

def check_connection_url(url):
    try:
        # 1) Fast TCP reachability check → fail in ~5s (not 30s) with a clear reason.
        reachable, reason = probe_tcp(url, timeout=5)
        if not reachable:
            return {"status": "error", "message": reason}

        # 2) Try to actually open the stream and read one frame.
        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        if not cap.isOpened():
            cap.release()
            return {"status": "error", "message": "Port mở nhưng không mở được luồng RTSP (sai user/pass, sai path, hoặc codec không hỗ trợ)."}

        ret, frame = cap.read()
        cap.release()

        if not ret:
            return {"status": "error", "message": "Mở được kết nối nhưng không đọc được frame (stream trống hoặc codec không hỗ trợ)."}

        return {"status": "success", "message": "Connection successful"}

    except Exception as e:
        return {"status": "error", "message": str(e)}
