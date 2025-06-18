import requests
import time
from datetime import datetime, timezone


video_id = "6848fc793c79bf5c80e62ca1"
url = f"http://localhost:8080/api/videos/{video_id}/metadata"

# Dữ liệu metadata cần cập nhật
data = {
    "video_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "person_list": ["PER001"],
    "end_time": "2023-01-01T00:00:00.000Z"
}

# Nếu có cần token:
headers = {
    "Content-Type": "application/json",
    # "Authorization": "Bearer <your_token>"
}

response = requests.put(url, json=data, headers=headers)


if response.status_code == 200 or response.status_code == 204:
    print("✅ Cập nhật thành công:", response.json())
elif response.status_code == 400:
    print("⚠️ Lỗi dữ liệu:", response.json())
else:
    print(f"❌ Lỗi {response.status_code}: {response.text}")


