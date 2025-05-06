import cv2
import os
import time
import queue
import threading
import json
import mediapipe as mp
from datetime import datetime, timezone
from flask import Flask, Response, render_template
from flask_socketio import SocketIO
import redis
from .save_metadata import create_video, save_video, update_video
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv
# from .face_rec_model import process_frame#, load_models
from modules.storage.multi_task_model_v3 import multy_task_model, load_models
# import config
from modules.multi_task import config

# Load biến môi trường
load_dotenv()
URL_CAM = os.getenv("URL_CAM")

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
VIDEO_DIR = r"ssc\videos"
os.makedirs(VIDEO_DIR, exist_ok=True)

app = Flask(__name__)
socketio = SocketIO(app)

current_frame = None

# models = load_models()

model_face_person, model_face_id, class_face_id, lstm_classifier, device = load_models()
LABELS = config.LABELS_ACTION

pose_detector = mp.solutions.pose.Pose(
    min_detection_confidence=0.5, min_tracking_confidence=0.5
)
mp_to_coco_map = config.MP_TO_COCO_MAP
buffer_window = []


# def detect_person(frame):
#     try:
#         list_id = []
#         list_name = process_frame(frame, models)

#         for name in list_name:
#             if name == "Tong Cong Binh":
#                 list_id.append("PER_1")
#             elif name == "Hoang Duc Trung":
#                 list_id.append("PER_2")
#             elif name == "Le Hoang Son":
#                 list_id.append("PER_3")
#             elif name == "Unknown":
#                 list_id.append("PER_5")
#             else:
#                 list_id.append("PER_4")

#         return list_id
#     except Exception as e:
#         print(f"❌ Lỗi trong hàm detect_person: {str(e)}")
#         return []


def detect_multi_task(frame):
    try:
        list_id = []
        out, name_f_e_list, face_boxes, name_action_list, person_boxes = (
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

        for name in name_f_e_list:
            if name == "Tong Cong Binh":
                list_id.append("PER_1")
            elif name == "Hoang Duc Trung":
                list_id.append("PER_2")
            elif name == "Le Hoang Son":
                list_id.append("PER_3")
            elif name == "Unknown":
                list_id.append("PER_5")
            else:
                list_id.append("PER_2")

        return list_id, name_action_list
    except Exception as e:
        print(f"❌ Lỗi trong hàm detect_multi_task: {str(e)}")
        return []


def upload_video(video_queue):
    print("🚀 Bắt đầu upload video...")
    while True:
        try:
            video_id, video_end_time, video_path, person_list, action_list = video_queue.get(
                timeout=5
            )

            if video_path is None:
                break

            try:
                response = cloudinary.uploader.upload(video_path, resource_type="video")
                mp4_url = response["secure_url"].replace("/upload/", "/upload/f_auto/")

                update_video(video_id, video_end_time, mp4_url, person_list, action_list)

                print(f"✅ Upload thành công: {video_path} → {mp4_url}")

                if AUTO_CLEANUP:
                    os.remove(video_path)
                    print(f"🧹 Xoá video: {video_path}")

            except Exception as e:
                print(f"❌ Lỗi upload: {str(e)}")

            finally:
                video_queue.task_done()
        except queue.Empty:
            continue


# def upload_frame(frame_queue):
#     print("🚀 Bắt đầu upload frame...")
#     while True:
#         try:
#             video_id, frame_number, timestamp, person_ids = frame_queue.get(timeout=1)
#             if person_ids:
#                 # 📥 Lưu frame vào database (dù có người hay không)
#                 frame_data = create_frame(video_id=video_id, frame_number=frame_number, timestamp=timestamp, person_ids=person_ids)
#                 save_frame(frame_data)
#                 frame_queue.task_done()

#         except queue.Empty:
#             continue


def record_video(cap, video_queue, camera_id, duration):
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    # Đặt FPS cố định, hoặc đo FPS thực tế nếu cần
    desired_fps = cap.get(cv2.CAP_PROP_FPS) or 10
    approximate_fps = 10
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")

    index = 0

    print("🔍 Đang tải mô hình nhận diện...")
    while True:
        print(f"🎥 Bắt đầu quay video {index}...")
        start_time = time.time()
        video_start_time = datetime.utcnow().replace(tzinfo=timezone.utc)
        video = create_video(
            start_time=video_start_time, end_time=video_start_time, camera_id=camera_id
        )
        video_id = save_video(video)
        print("Save video: ", video_id)

        video_path = os.path.join(VIDEO_DIR, f"segment_{index}.mp4")
        out = cv2.VideoWriter(video_path, fourcc, approximate_fps, (width, height))

        seen = set()
        person_list = {}  # Initialize as empty dictionary
        
        while (
            datetime.utcnow().replace(tzinfo=timezone.utc) - video_start_time
        ).total_seconds() < duration:

            ret, frame = cap.read()
            if not ret:
                print("⚠️ Lỗi đọc khung hình!")
                time.sleep(0.05)  # Đợi nhẹ cho đỡ spam read fail
                break

            timestamp = datetime.utcnow().replace(tzinfo=timezone.utc)
            try:
                person_ids, action_list = detect_multi_task(frame)
                if person_ids is not None:
                    for person_id in person_ids:
                        if person_id not in seen:
                            seen.add(person_id)
                            person_list[person_id] = [timestamp]
                        else:
                            person_list[person_id].append(timestamp)

            except Exception as e:
                print(f"⚠️ Lỗi khi nhận diện người: {str(e)}")
                person_ids = []

            _, buffer = cv2.imencode(".jpg", frame)
            frame_bytes = buffer.tobytes()

            redis_client.set("latest_frame", frame_bytes)
            redis_client.set(
                "latest_detection",
                json.dumps({"ids": person_ids, "timestamp": timestamp.isoformat()}),
            )

            out.write(frame)
            # Tính thời gian đã trôi qua và điều chỉnh thời gian chờ để đạt được FPS mong muốn
            # elapsed_time = time.time() - frame_start_time
            # sleep_time = max(0, (1.0 / desired_fps) - elapsed_time)
            # time.sleep(sleep_time)

        out.release()
        video_end_time = datetime.utcnow().replace(tzinfo=timezone.utc)

        # print(f"✅ Video đã lưu: {video_path} (Frames có người: {len(frame_number_list)})")
        video_queue.put((video_id, video_end_time, video_path, person_list, action_list))

        index += 1


def main():
    print("🚀 Bắt đầu quay video...")
    cap = cv2.VideoCapture(r"C:\Users\admin\Downloads\output_video.mp4")

    if not cap.isOpened():
        print("❌ Không thể mở camera")
        return
    else:
        print("✅ Đã mở camera")

    video_queue = queue.Queue()
    # frame_queue = queue.Queue()

    upload_thread = threading.Thread(
        target=upload_video, args=(video_queue,), daemon=True
    )
    upload_thread.start()

    # Luồng upload frame
    # upload_frame_thread = threading.Thread(target=upload_frame, args=(frame_queue,), daemon=True)
    # upload_frame_thread.start()
    # print("thread upload frame")

    record_video(cap, video_queue, "CAM_1", 10)


def generate_stream():
    """Continuously fetches the latest processed frame from Redis"""
    while True:
        # print("🔄 Fetching frame...")
        frame_bytes = redis_client.get("latest_frame")
        if frame_bytes:
            # print("✅ Sent frame")
            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + frame_bytes + b"\r\n"
            )
        time.sleep(0.05)  # Reduce load on Redis


@app.route("/index")
def index():
    return render_template("index.html")


@app.route("/video_feed")
def video_feed():
    return Response(
        generate_stream(), mimetype="multipart/x-mixed-replace; boundary=frame"
    )


# if __name__ == '__main__':
#     main()
#     socketio.run(app, debug=True)
