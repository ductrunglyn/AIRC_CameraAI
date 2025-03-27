import cv2
import os
import time
import queue
import threading
import json
from datetime import datetime, timezone
from flask import Flask, Response, render_template
from flask_socketio import SocketIO
import redis
from .save_metadata import create_video, save_video, create_frame, save_frame, update_video_url, update_end_time, update_frame_number_list
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv
from .face_rec_model import get_id, load_models

# Load biến môi trường
load_dotenv()
URL_CAM = os.getenv("URL_CAM")

# Cấu hình Cloudinary
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET")
)

# Redis setup
redis_client = redis.StrictRedis(host='localhost', port=6379, db=0)

# Cấu hình chung
AUTO_CLEANUP = True
VIDEO_DIR = r"ssc\videos"
os.makedirs(VIDEO_DIR, exist_ok=True)

app = Flask(__name__)
socketio = SocketIO(app)

current_frame = None

models = load_models()

def detect_person(frame):
    list_id = []
    list_name = get_id(frame, models)
    for name in list_name:
        if name == "Tong Cong Binh":
            list_id.append("PER_1")
        elif name == "Hoang Duc Trung":
            list_id.append("PER_2")
        elif name == "Le Hoang Son":
            list_id.append("PER_3")
        elif name == "Unknown":
            list_id.append("PER_5")
        else:
            list_id.append("PER_4")

    return list_id

def upload_video(video_queue):
    print("🚀 Bắt đầu upload video...")
    while True:
        try:
            video_id, video_end_time, video_path, frame_number_list = video_queue.get(timeout=5)
            
            if video_path is None:
                break

            try:
                response = cloudinary.uploader.upload(video_path, resource_type="video")
                mp4_url = response["secure_url"].replace("/upload/", "/upload/f_auto/")
                
                update_video_url(video_id, mp4_url)  # Cập nhật URL cho đúng video_id

                print(f"✅ Upload thành công: {video_path} → {mp4_url}")

                if AUTO_CLEANUP:
                    os.remove(video_path)
                    print(f"🧹 Xoá video: {video_path}")

                
                update_end_time(video_id, video_end_time)

                update_frame_number_list(video_id, frame_number_list)

            except Exception as e:
                print(f"❌ Lỗi upload: {str(e)}")

            finally: 
                video_queue.task_done()
        except queue.Empty:
            continue

def upload_frame(frame_queue):
    print("🚀 Bắt đầu upload frame...")
    while True:
        try:
            video_id, frame_number, timestamp, person_ids = frame_queue.get(timeout=1)
            if person_ids:
                # 📥 Lưu frame vào database (dù có người hay không)
                frame_data = create_frame(video_id=video_id, frame_number=frame_number, timestamp=timestamp, person_ids=person_ids)
                save_frame(frame_data)
                frame_queue.task_done()

        except queue.Empty:
            continue

def record_video(cap, video_queue, frame_queue, camera_id, duration=20):
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    # Đặt FPS cố định, hoặc đo FPS thực tế nếu cần
    desired_fps = cap.get(cv2.CAP_PROP_FPS) or 10
    approximate_fps = 10
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')

    index = 0
    
    print("🔍 Đang tải mô hình nhận diện...")
    while True:
        print(f"🎥 Bắt đầu quay video {index}...")
        start_time = time.time()
        video_start_time = datetime.utcnow().replace(tzinfo=timezone.utc)
        video = create_video(start_time=video_start_time, end_time=video_start_time, camera_id=camera_id)
        video_id = save_video(video)
        print("Save video: ", video_id)

        video_path = os.path.join(VIDEO_DIR, f"segment_{index}.mp4")
        out = cv2.VideoWriter(video_path, fourcc, approximate_fps, (width, height))

        frame_number_list = []

        while (datetime.utcnow().replace(tzinfo=timezone.utc) - video_start_time).total_seconds() < duration:
            
            ret, frame = cap.read()
            if not ret:
                print("⚠️ Lỗi đọc khung hình!")
                time.sleep(0.05)  # Đợi nhẹ cho đỡ spam read fail
                break

            timestamp = datetime.utcnow().replace(tzinfo=timezone.utc)
            person_ids = detect_person(frame)

            if person_ids:
                frame_number = len(frame_number_list) + 1
                frame_number_list.append(frame_number)
                frame_queue.put((video_id, frame_number, timestamp, person_ids))

            _, buffer = cv2.imencode('.jpg', frame)
            frame_bytes = buffer.tobytes()

            redis_client.set("latest_frame", frame_bytes)
            redis_client.set("latest_detection", json.dumps({"ids": person_ids, "timestamp": timestamp.isoformat()}))
            
            out.write(frame)
            # Tính thời gian đã trôi qua và điều chỉnh thời gian chờ để đạt được FPS mong muốn
            # elapsed_time = time.time() - frame_start_time
            # sleep_time = max(0, (1.0 / desired_fps) - elapsed_time)
            # time.sleep(sleep_time)


        out.release()
        video_end_time = datetime.utcnow().replace(tzinfo=timezone.utc)

        print(f"✅ Video đã lưu: {video_path} (Frames có người: {len(frame_number_list)})")
        video_queue.put((video_id, video_end_time, video_path, frame_number_list))
    
        index += 1
    
def main():
    print("🚀 Bắt đầu quay video...")
    cap = cv2.VideoCapture(URL_CAM)

    if not cap.isOpened():
        print("❌ Không thể mở camera")
        return
    else:
        print("✅ Đã mở camera")

    video_queue = queue.Queue()
    frame_queue = queue.Queue()


    upload_thread = threading.Thread(target=upload_video, args=(video_queue,), daemon=True)
    upload_thread.start()
    print("thread upload video")
    
    # Luồng upload frame
    upload_frame_thread = threading.Thread(target=upload_frame, args=(frame_queue,), daemon=True)
    upload_frame_thread.start()
    print("thread upload frame")

    record_video(cap, video_queue, frame_queue, "CAM_1", 10)
    # record_video_thread = threading.Thread(target=record_video, args=(cap, video_queue, frame_queue, "CAM_1", 10))
    # record_video_thread.start()
    # print("thread record video")
 
def generate_stream():
    """Continuously fetches the latest processed frame from Redis"""
    while True:
        # print("🔄 Fetching frame...")
        frame_bytes = redis_client.get("latest_frame")
        if frame_bytes:
            # print("✅ Sent frame")
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' +
                   frame_bytes + b'\r\n')
        time.sleep(0.05)  # Reduce load on Redis

@app.route('/index')
def index():
    return render_template('index.html')

@app.route('/video_feed')
def video_feed():
    return Response(generate_stream(), mimetype='multipart/x-mixed-replace; boundary=frame')

# if __name__ == '__main__':
#     main()
#     socketio.run(app, debug=True)
    