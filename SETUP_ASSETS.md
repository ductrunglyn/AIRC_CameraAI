# 📦 Tài nguyên cần tải thêm (không có trên GitHub)

Repo này **không chứa** model weights, file cấu hình bí mật và video — do giới hạn dung lượng
của GitHub và lý do bảo mật. Khi cài đặt trên máy mới, làm theo 3 bước dưới đây.

---

## 1. Model weights (BẮT BUỘC — tải từ Google Drive)

Tải `SmartCamera_models.tar.gz` từ Google Drive, giải nén **tại thư mục gốc của repo**:

```bash
tar -xzf SmartCamera_models.tar.gz -C /đường/dẫn/tới/CameraAnNinh
```

Sau khi giải nén phải có đúng 4 file sau (đường dẫn khai báo trong
[`modules/multi_task/config.py`](modules/multi_task/config.py)):

| Dung lượng | Đường dẫn | Dùng cho |
|---|---|---|
| 22 MB | `modules/multi_task/Face_And_Person/best_weight/best_10k_img.pt` | YOLO phát hiện người + khuôn mặt |
| 92 MB | `modules/multi_task/FaceRecognitionAIRC/Models/20180402-114759.pb` | FaceNet trích đặc trưng khuôn mặt |
| 3.8 MB | `modules/multi_task/FaceRecognitionAIRC/Models/AIRC_Face.pkl` | Bộ phân lớp nhận diện danh tính |
| 212 KB | `modules/multi_task/HumanActionRecognition/models/epoch=394-step=17774.ckpt` | LSTM nhận diện hành vi |

> Các weight phụ (`yolov8m.pt`, `last_10k_img.pt`, `best275.pt`, `yolov8n-face.pt`…) **không bắt buộc**
> để chạy hệ thống — chỉ cần khi huấn luyện lại.

---

## 2. File cấu hình `.env` (BẮT BUỘC — tự tạo, KHÔNG tải từ Drive công khai)

> ### ⚠️ CẢNH BÁO BẢO MẬT QUAN TRỌNG
> **TUYỆT ĐỐI KHÔNG** upload các file `.env` / `env.config.json` lên thư mục Google Drive đang để
> **public**. Chúng chứa mật khẩu MongoDB, JWT secret và Cloudinary API secret thật — ai có link
> cũng đọc được và có thể chiếm tài khoản. Hãy tự tạo lại từ file `.example` như dưới đây.

Cần tạo 4 file (đều đã được `.gitignore`):

| File | Tạo từ | Nội dung chính |
|---|---|---|
| `backend/.env` | `backend/.env.example` | `MONGO_DB_URL`, `PORT`, `JWT_*`, `FE_BASE_URL` |
| `frontend/.env` | `frontend/.env.example` | `NEXT_PUBLIC_API_BASE_URL`, `PORT`, `NODE_ENV` |
| `modules/.env` | (xem mẫu dưới) | `NEXT_PUBLIC_API_BASE_URL`, `CLOUDINARY_*` |
| `env.config.json` | (tuỳ chọn) | cấu hình gộp |

Mẫu `modules/.env`:
```env
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8081/api
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>
```

**Lưu ý cấu hình quan trọng:**
- `NEXT_PUBLIC_API_BASE_URL` trong `modules/.env` phải trỏ đúng cổng backend đang chạy.
- `NEXT_PUBLIC_API_BASE_URL` trong `frontend/.env` là biến **trình duyệt** dùng → nếu truy cập từ
  mạng ngoài, phải đặt là IP/domain **public** của server (không dùng `localhost`/IP LAN).
- Backend gọi AI server qua `AI_SERVER_URL` (mặc định `http://127.0.0.1:1102`). Nếu chạy uvicorn ở
  cổng khác, thêm `AI_SERVER_URL=http://127.0.0.1:<port>` vào `backend/.env`.

---

## 3. Thư mục `videos/` (KHÔNG cần tải)

`videos/` chỉ chứa các đoạn video **do hệ thống tự ghi ra** khi chạy (`segment_*.mp4`) — không cần
cho việc cài đặt. Thư mục sẽ được tự tạo lại khi chạy.

---

## ▶️ Chạy hệ thống sau khi cài

Cần **4 terminal** riêng (kèm Redis đang chạy):

```bash
# 1. Redis (bắt buộc — dùng cho stream real-time)
redis-server

# 2. Backend
cd backend && npm i && npm run dev

# 3. Frontend
cd frontend && npm i && npm run dev

# 4. AI server — LƯU Ý: phải đúng cổng 1102 để khớp backend
pip install -r requirements.txt
uvicorn main:app --reload --port 1102
```

### Kiểm tra nhanh khi camera không lên hình
```bash
# Camera có tới được không? (thay <IP> và cổng RTSP)
ffprobe "rtsp://<user>:<pass>@<IP>:554/cam/realmonitor?channel=1&subtype=1"
```
Nếu lệnh trên timeout → vấn đề **mạng/port-forward**, không phải lỗi code. Camera phải nằm cùng LAN
với server (hoặc được NAT cổng 554). Server chỉ cần tới được camera; trình duyệt xem web thì
**không** cần kết nối trực tiếp tới camera.
