import os
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv

# Load biến môi trường
load_dotenv()

# Cấu hình Cloudinary từ biến môi trường
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET")
)

def upload_to_cloudinary(file_path):
    """Upload video lên Cloudinary và trả về URL có thể xem trực tiếp."""
    if not os.path.exists(file_path):
        print(f"❌ Lỗi: Không tìm thấy file {file_path}")
        return None

    try:
        response = cloudinary.uploader.upload(file_path, resource_type="video")

        # Tạo URL phát trực tiếp (MP4 hoặc HLS)
        base_url = response["secure_url"]
        mp4_url = base_url.replace("/upload/", "/upload/f_auto/")
        hls_url = base_url.replace("/upload/", "/upload/f_auto/") + ".m3u8"

        print(f"✅ Upload thành công!\n📺 MP4 URL: {mp4_url}\n🎥 HLS Stream URL: {hls_url}")
        return mp4_url, hls_url
    except Exception as e:
        print(f"❌ Upload thất bại: {str(e)}")
        return None

if __name__ == "__main__":
    file_path = "temp_video.mp4"  # Thay đường dẫn file tại đây
    upload_to_cloudinary(file_path)
