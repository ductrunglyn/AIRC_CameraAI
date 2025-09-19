<div align="center">
  <div style="font-size: 36px;"><b>Smart Camera System</b></div>
  <div style="font-size: 14px;"><a href="../README.md">EN</a> | VN</div>
</div>

---

# 📖 Giới thiệu chung
📌 ***Smart Camera*** là giải pháp giám sát thông minh ứng dụng công nghệ AI nhằm nâng cao an ninh và hiệu quả quản lý.  
Hệ thống tiếp nhận dữ liệu từ camera, phân tích theo thời gian thực và cung cấp thông tin qua giao diện trực quan.

🔑 ***Đặc điểm nổi bật***
- **Nhận diện khuôn mặt:** Xác định và phân biệt cá nhân, hỗ trợ quản lý ra vào.  
- **Phát hiện hành vi bất thường:** Cho phép định nghĩa hành vi theo từng khu vực và phát hiện mức độ bất thường.  
- **Quản lý dữ liệu tập trung:** Lưu trữ video và metadata, hỗ trợ truy vấn nhanh chóng và chính xác.  
- **Hiển thị real-time:** Trực quan hóa luồng camera cùng các thống kê hoạt động.  

🛠️ ***Công nghệ sử dụng***
- **Backend:** Express.js + TypeScript, FastAPI (Python + Uvicorn)  
- **Frontend:** React + TypeScript  
- **AI & Xử lý hình ảnh:** OpenCV, Facenet, Mediapipe Pose, LSTM,...  
- **Xử lý real-time:** Redis (truyền nhận và cache dữ liệu hình ảnh)  
- **Lưu trữ:** Cloudinary (quản lý hình ảnh và video)  
- **Cơ sở dữ liệu:** MongoDB  

---

# 🏗️ Kiến trúc hệ thống

### 📊 Sơ đồ luồng xử lý

<p align="center">
  <img src="image/work_flow.png" alt="System Workflow" />
</p>

### 🔄 Hệ thống Smart Camera hoạt động theo các bước chính:
1. **Camera** gửi dữ liệu hình ảnh/video vào hệ thống.
2. **Multi-task Model** xử lý dữ liệu để nhận diện khuôn mặt và hành vi.
3. Hình ảnh sau khi xử lý nhận diện:
   - Ghi vào **Redis** để phục vụ hiển thị real-time trên giao diện.
   - Lưu thành **Video File** và tải lên **Cloudinary**.
4. **Cloudinary** trả về **URL**, sau đó cùng với các **Outputs** (metadata, kết quả AI) được chuyển thành định dạng **JSON**.
5. Toàn bộ metadata và đường dẫn media được lưu trong **MongoDB** để phục vụ truy vấn và quản lý.
6. **Frontend** lấy dữ liệu từ Redis và MongoDB để hiển thị real-time và thống kê.

# 📂 Cấu trúc thư mục
```
/CameraAnNinh
├── backend/                   # Backend (Express.js + TypeScript)
├── frontend/                  # Frontend (React + TypeScript)
├── modules/                   # Xử lý AI (Python + Uvicorn)
├── scripts/                   # Kịch bản kiểm tra & thiết lập hệ thống
├── docs/                      # Tài liệu dự án
├── main.py                    # Khởi chạy AI module
├── requirements.txt           # Thư viện Python
├── env.config.json            # Cấu hình môi trường
└── README.md                  # Thông tin dự án & hướng dẫn sử dụng
```

# ⚙️ Cài đặt


### 📋 Yêu cầu

| Công nghệ       | Phiên bản / Ghi chú                                     |
|:------------------|:----------------------------------------------------------|
| Python        | [**3.9** ](https://www.python.org/downloads/)                                                 |
| Node.js       | [**≥20.17.0**](https://nodejs.org/en/download)                                              |
| Redis Server  | [Hướng dẫn cài đặt](WSL_and_Redis.vi.md) |
| MongoDB       | Local hoặc [MongoDB Atlas](https://www.mongodb.com/products/platform/atlas-database)                                 |
| Cloudinary    | [Đăng ký](https://cloudinary.com/) và cấu hình API Key & Secret                           |

### 📥 Clone repository về máy

```bash
git clone https://github.com/ductrunglyn/CameraAnNinh.git
cd CameraAnNinh
```

### 🛠️ Cài đặt các dependencies cần thiết

- Backend:
```bash
cd backend && npm i
```

- Frontend:
```bash
cd frontend && npm i
```
- AI modules: 
```bash
pip install -r requirements.txt
```


# ▶️ Chạy chương trình

⚠️ **Lưu ý:** Mỗi dịch vụ (Backend, Frontend, AI modules) cần được chạy trên **một terminal riêng**. Ngoài ra, bạn cũng cần mở thêm một terminal dành cho **WSL**.

### 🚀 Môi trường Development (DEV)

- Backend: 
```bash
cd backend && npm run dev
```

- Frontend:
```bash
cd frontend && npm run dev
```

- AI modules:
```bash
uvicorn main:app --reload
```

### 📦 Môi trường Triển khai (DEPLOY)
- Backend: 
```bash
cd backend && npm run bulid && npm run start
```

- Frontend:
```bash
cd frontend && npm run bulid && npm run start
```

- AI modules:
```bash
uvicorn main:app
```
