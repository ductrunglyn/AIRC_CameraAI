import os
import sys
import cv2
from save_video import record_video, upload_video
from save_metadata import create_video_with_detections

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from modules.face_recognition.src.face_rec_cam import main
import queue
import threading
import time
from datetime import datetime

# Hàng đợi để truyền video giữa hai luồng
video_queue = queue.Queue()
url_queue = queue.Queue()



if __name__ == "__main__":
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("❌ Không thể mở camera!")

    # Tạo và chạy hai luồng song song
    threading.Thread(target=record_video, args=(cap, video_queue, 10), daemon=True).start()
    threading.Thread(target=upload_video, args=(video_queue, url_queue),daemon=True).start()
    
    time.sleep(5)
    url = url_queue.get(timeout=11)
    threading.Thread(target=create_video_with_detections, args=(url,),daemon=True).start()

    try:
        while True:
            time.sleep(1)  # Giữ chương trình chạy
    except KeyboardInterrupt:
        print("\n🛑 Dừng chương trình!")
