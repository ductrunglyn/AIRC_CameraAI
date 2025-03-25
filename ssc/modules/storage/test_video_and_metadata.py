import cv2
import os
import time
import random
import queue
import threading
from datetime import datetime, timezone
from save_metadata import create_video, save_video, create_frame, save_frame, update_video_url, update_end_time, update_frame_number_list
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv
from face_rec_model import get_id, load_models

# Load biến môi trường
load_dotenv()
URL_CAM = os.getenv("URL_CAM")

# Cấu hình Cloudinary
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET")
)

# Cấu hình chung
AUTO_CLEANUP = True
VIDEO_DIR = r"ssc\videos"
os.makedirs(VIDEO_DIR, exist_ok=True)

# ⚡ Mô phỏng phát hiện người
def detect_person(frame):
    """Giả lập phát hiện nhiều người, 90% có ít nhất 1 người"""
    if random.random() < 0.9:  # 90% có người
        num_persons = random.randint(1, 5)  # Số lượng người ngẫu nhiên (từ 1 đến 5)
        return [f"PER_{random.randint(1, 5)}" for _ in range(num_persons)]
    else:
        return []  # 10% không có người

models = load_models()

def dectect_person_1(frame):
    list_id = []
    list_name = get_id(frame, models=models)
    for name in list_name:
        if name == "Tong Cong Binh":
            list_id.append("PER_1")
        else:
            list_id.append("PER_2")
    return list_id

# def record_video(cap, video_queue, frame_queue, camera_id, duration=10):
#     width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
#     height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
#     fps = cap.get(cv2.CAP_PROP_FPS) or 10
#     fourcc = cv2.VideoWriter_fourcc(*'mp4v')
#     total_frame = int(fps * duration)

#     index = 0

#     while True:
#         start_time = datetime.utcnow().replace(tzinfo=timezone.utc)
#         end_time = datetime.utcnow().replace(tzinfo=timezone.utc)
#         video = create_video(start_time=start_time, end_time=end_time, camera_id=camera_id)
#         video_id = save_video(video)

#         video_path = os.path.join(VIDEO_DIR, f"segment_{index}.mp4")
#         out = cv2.VideoWriter(video_path, fourcc, fps, (width, height))

#         frame_number_list = []
#         frame_number = 0  # Đếm số frame


#         while frame_number <= total_frame:

#             check_1 = time.time()

#             ret, frame = cap.read()
#             if not ret:
#                 print("⚠️ Lỗi đọc khung hình!")
#                 break

#             frame_number += 1
#             timestamp = datetime.utcnow().replace(tzinfo=timezone.utc)
#             # time.sleep(5)
#             # print("Time read cap: ", time.time() - check_1)
#             check_2 = time.time()

#             person_ids = dectect_person_1(frame)  # Phát hiện người
#             # print("Time detect: ", time.time() - check_2)

#             # frame_queue.put(video_id, frame_number, timestamp, person_ids)
            
#             if person_ids:  
#                 frame_number_list.append(frame_number)  # Lưu frame có người
#                 frame_queue.put((video_id, frame_number, timestamp, person_ids))

#             check_4 = time.time()
#             out.write(frame)
#             # print("Time write: ", time.time() - check_4)
#             # time.sleep(1/fps)
#             time.sleep(0.1)

#             cv2.imshow("Camera Feed", frame)
#             if cv2.waitKey(1) & 0xFF == ord('q'):
#                 break

#         out.release()

#         print(f"✅ Video đã lưu: {video_path} (Frames có người: {len(frame_number_list)})")
#         video_queue.put((video_id, video_path, frame_number_list))  # Đẩy video_id + đường dẫn vào hàng đợi
#         index += 1

#     cap.release()
#     cv2.destroyAllWindows()
def record_video(cap, video_queue, frame_queue, camera_id, duration=10):
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    # Đặt FPS cố định, hoặc đo FPS thực tế nếu cần
    desired_fps = cap.get(cv2.CAP_PROP_FPS) or 10
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')

    index = 0

    while True:
        start_time = time.time()
        video_start_time = datetime.utcnow().replace(tzinfo=timezone.utc)
        video = create_video(start_time=video_start_time, end_time=video_start_time, camera_id=camera_id)
        video_id = save_video(video)

        video_path = os.path.join(VIDEO_DIR, f"segment_{index}.mp4")
        out = cv2.VideoWriter(video_path, fourcc, desired_fps, (width, height))

        frame_number_list = []

        while time.time() - start_time < duration:
            frame_start_time = time.time()
            
            ret, frame = cap.read()
            if not ret:
                print("⚠️ Lỗi đọc khung hình!")
                break

            timestamp = datetime.utcnow().replace(tzinfo=timezone.utc)
            person_ids = dectect_person_1(frame)

            if person_ids:
                frame_number = len(frame_number_list) + 1
                frame_number_list.append(frame_number)
                frame_queue.put((video_id, frame_number, timestamp, person_ids))

            out.write(frame)

            cv2.imshow("Camera Feed", frame)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

            # Tính thời gian đã trôi qua và điều chỉnh thời gian chờ để đạt được FPS mong muốn
            elapsed_time = time.time() - frame_start_time
            sleep_time = max(0, (1.0 / desired_fps) - elapsed_time)
            time.sleep(sleep_time)

        out.release()

        print(f"✅ Video đã lưu: {video_path} (Frames có người: {len(frame_number_list)})")
        video_queue.put((video_id, video_path, frame_number_list))
        index += 1

    cap.release()
    cv2.destroyAllWindows()

def upload_video(video_queue):
    while True:
        try:
            video_id, video_path, frame_number_list = video_queue.get(timeout=5)
            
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

                # save_frame(frame_list) 
                
                update_end_time(video_id)

                update_frame_number_list(video_id, frame_number_list)

            except Exception as e:
                print(f"❌ Lỗi upload: {str(e)}")

            finally: 
                video_queue.task_done()
        except queue.Empty:
            continue

def upload_frame(frame_queue):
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

def main():
    cap = cv2.VideoCapture(URL_CAM)  # Mở camera một lần duy nhất
    if not cap.isOpened():
        print("❌ Không thể mở camera")
        return

    video_queue = queue.Queue()
    frame_queue = queue.Queue()

    # Luồng quay video
    record_thread = threading.Thread(target=record_video, args=(cap, video_queue, frame_queue, "CAM_1", 10), daemon=True)
    record_thread.start()

    # Luồng upload video
    upload_thread = threading.Thread(target=upload_video, args=(video_queue,), daemon=True)
    upload_thread.start()

    # Luồng upload frame
    frame_queue = queue.Queue()
    upload_frame_thread = threading.Thread(target=upload_frame, args=(frame_queue,), daemon=True)

    try:
        while True:
            time.sleep(1)  # Giữ chương trình chạy
    except KeyboardInterrupt:
        print("\n🛑 Dừng chương trình!")

if __name__ == "__main__":
    main()
