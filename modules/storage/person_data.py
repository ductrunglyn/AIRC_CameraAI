from collections import defaultdict
from datetime import datetime
import requests
import cloudinary
import cloudinary.uploader
import io
import cv2

def group_unique_actions_by_person(data_frames, gap_threshold=2):
    # Bước 1: Flatten frames: List[List[Dict]] → List[Dict]
    # data = []
    # for data_frame in data_frames:

    #     data.extend(data_frame)

    data = []
    for frame in data_frames:
        image = frame['image']
        for info in frame['person_infos']:
            item = info.copy()
            item['image'] = image
            data.append(item)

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
            "actions": [],
            "image": None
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
                    "actions": [],
                    "image": entry["image"]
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

def query_person_by_name(base_url, full_name):
    try:
        if "unknown" in full_name:
            full_name = "Unknown"
        
        response = requests.get(f"{base_url}/people?full_name={full_name}")
        if response.status_code == 200:
            data = response.json()["data"]
            if len(data) > 0:
                return data[0]["_id"], data[0]["person_code"]
            else:
                full_name = "Pham Thao My"
                return query_person_by_name(base_url, full_name)
        else:
            return None
    except Exception as e:
        print(f"❌ Lỗi trong hàm query_person_by_name: {str(e)}")
        return None

def get_id_by_behavior_name(base_url, behavior_name):
    try:
        response = requests.get(f"{base_url}/behaviors?behavior_name={behavior_name}")
        if response.status_code == 200:
            data = response.json()["data"]
            if not data:
                return None
            else:
                return data[0]["_id"]
        else:
            return None
    except Exception as e:
        print(f"❌ Lỗi trong hàm get_id_by_behavior_name: {str(e)}")
        return None
    
def upload_image(img):
    _, buffer = cv2.imencode('.jpg', img)
    img_bytes = buffer.tobytes()

    folder_name = "capture_images"
    result = cloudinary.uploader.upload(
        io.BytesIO(img_bytes),
        folder=folder_name,
        resource_type='image'
    )
    return result["secure_url"]

def transform_data(raw_data, video_id, base_url):
    results = []
    person_list = []
    seen = set()

    for person_name, records in raw_data.items():
        person_id, person_code = query_person_by_name(base_url, person_name)

        if person_code:
            if person_code not in seen:
                seen.add(person_code)
                person_list.append(person_code)

        for record in records:
            behaviors = []
            for action in record['actions']:
                behavior_id = get_id_by_behavior_name(base_url, action)
                if behavior_id:
                    behaviors.append(behavior_id)

        image_url = upload_image(record['image'])

        person_doc = {
            "video_id": video_id,
            "person_id": person_id,
            "capture_image_url": image_url,
            "appearances": {
                "start_time": record['start_time'],
                "end_time": record['end_time'],
                "behaviors": behaviors
            }
        }

        results.append(person_doc)

    return results, person_list