import queue
import threading
import time
import os
import sys
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv


current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from modules.storage.main import AUTO_CLEANUP
from modules.storage.save_metadata import create_frame, save_frame, update_end_time, update_frame_number_list, update_video_url
from modules.storage import queue_manager  # ✅ Import the singleton

# Load biến môi trường
load_dotenv()
URL_CAM = os.getenv("URL_CAM")

# Cấu hình Cloudinary
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET")
)

def upload_video_worker(video_queue):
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

def process_frame_worker(frame_queue):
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

def start_workers(video_queue, frame_queue):
    """Start background workers"""
    threading.Thread(target=upload_video_worker, args=(video_queue,), daemon=True).start()
    threading.Thread(target=process_frame_worker,  args=(frame_queue,),daemon=True).start()
    print("✅ Workers started.")
