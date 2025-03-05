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

# Cấu hình chung
VIDEO_PATH = "temp_video.mp4"
FPS = int(os.getenv("FPS", "20"))
DURATION = int(os.getenv("DURATION", "5"))
AUTO_CLEANUP = os.getenv("AUTO_CLEANUP", "true").lower() == "true"


def record_video(duration=DURATION, fps=FPS):
    """Ghi video từ camera trong khoảng thời gian nhất định."""
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("❌ Không thể mở camera!")
        return False

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(VIDEO_PATH, fourcc, fps, (width, height))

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

    cap.release()
    out.release()
    cv2.destroyAllWindows()
    print(f"✅ Video đã lưu tại {VIDEO_PATH}")
    return True


def upload_to_cloudinary(file_path=VIDEO_PATH):
    """Upload video lên Cloudinary và lấy URL phát trực tiếp."""
    if not os.path.exists(file_path):
        print("❌ Không tìm thấy file để upload!")
        return None

    try:
        response = cloudinary.uploader.upload(file_path, resource_type="video")
        base_url = response["secure_url"]
        mp4_url = base_url.replace("/upload/", "/upload/f_auto/")
        print(f"✅ Upload thành công!\n📺 MP4: {mp4_url}")
        return mp4_url
    except Exception as e:
        print(f"❌ Lỗi upload: {str(e)}")
        return None


def cleanup(file_path=VIDEO_PATH):
    """Xóa file tạm sau khi upload."""
    if os.path.exists(file_path):
        os.remove(file_path)
        print(f"🗑️ Đã xóa file tạm: {file_path}")


def main():
    if record_video():
        urls = upload_to_cloudinary()
        if AUTO_CLEANUP and urls:
            cleanup()


if __name__ == "__main__":
    main()
