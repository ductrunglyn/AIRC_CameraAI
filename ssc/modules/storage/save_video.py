import os
import cv2
import time
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv

# Load biến môi trường
load_dotenv()

# Cấu hình Cloudinary
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET")
)

# video_queue = queue.Queue()
# url_queue = queue.Queue()

# Cấu hình chung
AUTO_CLEANUP = True
VIDEO_DIR = "videos"
os.makedirs(VIDEO_DIR, exist_ok=True)

def record_video(cap, video_queue, duration):
    """Quay video liên tục và lưu vào hàng đợi."""
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')

    index = 0
    while True:
        video_path = os.path.join(VIDEO_DIR, f"segment_{index}.mp4")
        out = cv2.VideoWriter(video_path, fourcc, fps, (width, height))

        start_time = time.time()
        while time.time() - start_time < duration:
            ret, frame = cap.read()
            if not ret:
                print("⚠️ Lỗi đọc khung hình!")
                break
            out.write(frame)
            cv2.imshow('Recording', frame)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

        out.release()

        print(f"✅ Video segment đã lưu: {video_path}")
        video_queue.put(video_path)
        index += 1
        if video_queue.qsize() is None:
            print("❌ Không lưu được!")
        else: print("Num of vid: ", video_queue.qsize())

    cap.release()
    cv2.destroyAllWindows()

def upload_video(video_queue, url_queue):
    """Luồng upload video từ hàng đợi lên Cloudinary và dọn dẹp."""
    while True:
        video_path = video_queue.get()
        if video_path is None:
            break 

        try:
            response = cloudinary.uploader.upload(video_path, resource_type="video")
            mp4_url = response["secure_url"].replace("/upload/", "/upload/f_auto/")
            url_queue.put(mp4_url)

            print(f"✅ Upload thành công: {video_path}")

            if AUTO_CLEANUP:
                os.remove(video_path)

        except Exception as e:
            print(f"❌ Lỗi upload: {str(e)}")

        finally: 
            video_queue.task_done()
