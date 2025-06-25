import warnings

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
from collections import defaultdict
import redis
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv
from ..multi_task import config

from ..multi_task.multi_task_model_v3 import multy_task_model, load_models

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

def calculate_iou(boxA, boxB):
    # Unpack
    xA1, yA1, xA2, yA2 = boxA
    xB1, yB1, xB2, yB2 = boxB

    # Intersection
    x_left = max(xA1, xB1)
    y_top = max(yA1, yB1)
    x_right = min(xA2, xB2)
    y_bottom = min(yA2, yB2)

    if x_right < x_left or y_bottom < y_top:
        return 0.0

    inter_area = (x_right - x_left) * (y_bottom - y_top)
    boxA_area = (xA2 - xA1) * (yA2 - yA1)
    boxB_area = (xB2 - xB1) * (yB2 - yB1)

    iou = inter_area / float(boxA_area + boxB_area - inter_area)
    return iou

def assign_unknown_ids(frame_data_sequence, iou_threshold=0.5):
    tracked = []  # List of dicts: {id, box}
    id_counter = 0
    output = []

    for frame in frame_data_sequence:
        current_frame_output = []

        for entry in frame:
            if entry["name"] != "Unknown":
                current_frame_output.append(entry)
                continue

            matched_id = None
            for person in tracked:
                iou = calculate_iou(entry["person_box"], person["box"])
                if iou > iou_threshold:
                    matched_id = person["id"]
                    person["box"] = entry["person_box"]
                    break

            if matched_id is None:
                matched_id = f"unknown_{id_counter}"
                id_counter += 1
                tracked.append({"id": matched_id, "box": entry["person_box"]})

            entry["name"] = matched_id
            current_frame_output.append(entry)

        output.append(current_frame_output)

    return output

def group_unique_actions_by_person(frames, gap_threshold=2):
    # Bước 1: Flatten frames: List[List[Dict]] → List[Dict]
    data = []
    for frame in frames:
        data.extend(frame)

    # Bước 2: Gom theo name
    person_data = defaultdict(list)
    for entry in data:
        person_data[entry['name']].append(entry)

    result = {}

    for person, actions in person_data.items():
        # Sắp xếp theo thời gian
        actions.sort(key=lambda x: x['timestamp'])

        grouped = []
        current_group = {
            "start_time": None,
            "end_time": None,
            "actions": []
        }

        seen_actions = set()
        previous_time = None

        for entry in actions:
            current_time = datetime.fromisoformat(entry['timestamp'].replace("Z", "+00:00"))

            is_new_segment = (
                previous_time is None or 
                (current_time - previous_time).total_seconds() > gap_threshold
            )

            if is_new_segment:
                if current_group["start_time"]:
                    grouped.append(current_group)
                current_group = {
                    "start_time": entry["timestamp"],
                    "end_time": entry["timestamp"],
                    "actions": []
                }
                seen_actions = set()

            current_group["end_time"] = entry["timestamp"]

            if entry["action"] not in seen_actions:
                current_group["actions"].append(entry["action"])
                seen_actions.add(entry["action"])

            previous_time = current_time

        if current_group["start_time"]:
            grouped.append(current_group)

        result[person] = grouped

    return result

def query_person_by_name(full_name):
    # Giả lập truy vấn database
    # Trả về person_id và person_info
    person_map = {
        "Tong Cong Binh": {
            "person_id": "683e768607439f5864c115d6",
            "person_info": {
                "person_code": "PER001",
                "full_name": "Tong Cong Binh",
                "position": "Intern",
                "latest_image_version": 1
            }
        },
        "Hoang Duc Trung": {
            "person_id": "683e768607439f5864c115d8",
            "person_info": {
                "person_code": "PER002",
                "full_name": "Hoang Duc Trung",
                "position": "Staff",
                "latest_image_version": 1
            }
        },
        "Le Hoang Son": {
            "person_id": "683e768607439f5864c115da",
            "person_info": {
                "person_code": "PER003",
                "full_name": "Le Hoang Son",
                "position": "Director",
                "latest_image_version": 1
            }
        },
        "Pham Thao My": {
            "person_id": "683e768607439f5864c115dc",
            "person_info": {
                "person_code": "PER004",
                "full_name": "Pham Thao My",
                "position": "Leader",
                "latest_image_version": 1
            }
        },
        "Unknown": {
            "person_id": "683e768607439f5864c115de",
            "person_info": {
                "person_code": "PER005",
                "full_name": "Unknown",
                "position": "Staff",
                "latest_image_version": 1
            }
        }
    }

    if "unknown" in full_name.lower():
        return person_map["Unknown"]["person_id"], person_map["Unknown"]["person_info"]

    # Nếu tên có trong person_map
    if full_name in person_map:
        return person_map[full_name]["person_id"], person_map[full_name]["person_info"]

    # Ngược lại, dùng mặc định là Pham Thao My
    return person_map["Pham Thao My"]["person_id"], person_map["Pham Thao My"]["person_info"]

def transform_data(raw_data, video_id):
    results = []

    for person_name, records in raw_data.items():
        person_id, person_info = query_person_by_name(person_name)
        appearances = []

        for record in records:
            behaviors = [action.capitalize() for action in record['actions']]
            appearances.append({
                "start_time": record['start_time'],
                "end_time": record['end_time'],
                "behaviors": behaviors
            })

        person_doc = {
            "video_id": video_id,
            "person_id": person_id,
            "capture_image_ids": [],
            "person_info": person_info,
            "appearances": appearances
        }

        results.append(person_doc)

    return results


def detect_multi_task(frame):
    try:
        list_id = []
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

        for name in name_f_e_list:
            if name == "Tong Cong Binh":
                list_id.append("PER001")
            elif name == "Hoang Duc Trung":
                list_id.append("PER002")
            elif name == "Le Hoang Son":
                list_id.append("PER003")
            elif name == "Unknown":
                list_id.append("PER005")
            else:
                list_id.append("PER004")
        
        # print("---->", person_infos)
        # person_infos = group_unique_actions_by_person(person_infos)
        # print("---->", person_infos)
        
        


        return list_id, name_action_list, person_infos
    except Exception as e:
        print(f"❌ Lỗi trong hàm detect_multi_task: {str(e)}")
        return None, None, None


def upload_video(video_queue):
    try:
        print("🚀 Bắt đầu upload video...")
        while True:
            try:
                video_id, video_end_time, video_path, person_ids, action_list, data_person_infos = video_queue.get(
                    timeout=5
                )

                if video_path is None:
                    break

                try:
                    frames_with_ids = assign_unknown_ids(data_person_infos)
                    grouped_result = group_unique_actions_by_person(frames_with_ids)
                    transformed_data = transform_data(grouped_result, video_id)
                    # print("---->", transformed_data)


                    response = cloudinary.uploader.upload(video_path, resource_type="video")
                    mp4_url = response["secure_url"].replace("/upload/", "/upload/f_auto/")
                    
                    url = f"{NEXT_PUBLIC_API_BASE_URL}/videos/{video_id}/metadata"

                    # Dữ liệu metadata cần cập nhật
                    data = {
                        "video_url": mp4_url,
                        "person_list": person_ids,
                        "end_time": video_end_time
                    }

                    # Nếu có cần token:
                    headers = {
                        "Content-Type": "application/json",
                        # "Authorization": "Bearer <your_token>"
                    }

                    response = requests.put(url, json=data, headers=headers)

                    url_person_appearance = f"{NEXT_PUBLIC_API_BASE_URL}/person-appearances/many"

                    response = requests.post(url_person_appearance, json=transformed_data, headers=headers)
                    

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
    except Exception as e:
        import traceback
        print("❌ LỖI trong upload_video")
        traceback.print_exc()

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
                # "Authorization": f"Bearer {your_access_token}"  # Nếu cần
            }
            response = requests.post(url, json=data, headers=headers)
            if response.status_code == 200:
                video_id = response.json()["data"]["_id"]
                print(f"✅ Video đã được tạo: {video_id}")
            else:
                # Xử lý lỗi
                print("Error:", response.text)

            video_path = os.path.join(VIDEO_DIR, f"segment_{index}.mp4")
            out = cv2.VideoWriter(video_path, fourcc, approximate_fps, (width, height))

            seen = set()
            data_person_infos = []
            person_list = {} 
            
            while is_recording and(
                datetime.utcnow().replace(tzinfo=timezone.utc) - video_start_time
            ).total_seconds() < duration:

                ret, frame = cap.read()
                if not ret:
                    print("⚠️ Lỗi đọc khung hình!")
                    time.sleep(0.05)  # Đợi nhẹ cho đỡ spam read fail
                    break

                timestamp = datetime.utcnow().replace(tzinfo=timezone.utc)
                try:
                    person_ids, action_list, person_infos = detect_multi_task(frame)
                    if person_ids is not None:
                        for person_id in person_ids:
                            seen.add(person_id)
                    # person_ids, action_list = detect_multi_task(frame)
                    # if person_ids is not None:
                    #     for person_id in person_ids:
                    #         if person_id not in seen:
                    #             seen.add(person_id)
                    #             person_list[person_id] = [timestamp]
                    #         else:
                    #             person_list[person_id].append(timestamp)
                    if person_infos is not None:
                        data_person_infos.append(person_infos)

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

            out.release()
            video_end_time = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

            video_queue.put((video_id, video_end_time, video_path, person_ids, action_list, data_person_infos))

            index += 1
    except Exception as e:
        import traceback
        print("❌ LỖI trong record_video")
        traceback.print_exc()

def start_recording(camera_id, connection_string):
    try:
        global is_recording, recording_thread, video_queue

        print(camera_id, connection_string)

        if is_recording:
            print("⚠️ A video recording is already in progress.")
            return False
        
        if not camera_id or not connection_string:
            print("❌ Missing camera information: 'camera_id' or 'connection_string'.")
            return False

        print("🚀 Starting video recording...")

        try:
            connection_value = int(connection_string)
        except ValueError:
            connection_value = connection_string

        try:
            cap = cv2.VideoCapture(connection_value)

            if not cap.isOpened():
                print("❌ Failed to open the camera source.")
                return False
            else:
                print("✅ Camera opened successfully.")
        except Exception as e:
            print(e)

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
        return True
    except Exception as e:
        import traceback
        print("❌ LỖI trong start_recording")
        traceback.print_exc()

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
        cap = cv2.VideoCapture(url)
        if not cap.isOpened():
            return {"status": "error", "message": "Cannot open stream"}

        ret, frame = cap.read()
        cap.release()

        if not ret:
            return {"status": "error", "message": "Cannot read frame from stream"}
        
        return {"status": "success", "message": "Connection successful"}
    
    except Exception as e:
        return {"status": "error", "message": str(e)}
