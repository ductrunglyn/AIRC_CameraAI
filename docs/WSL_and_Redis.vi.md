<div align="center">
  <div style="font-size: 36px;"><b>Cài đặt Redis Server cho Smart Camera</b></div>
  <div style="font-size: 14px;"><a href="WSL_and_Redis.md">EN</a> | VN</div>
</div>

---

# 🐧 Dành cho Linux

📌 Cập nhật danh sách gói để đảm bảo cài đặt phiên bản mới nhất

```bash
sudo apt update
```

📌 Cài đặt Redis Server mà không cần xác nhận thủ công (`-y` tự động đồng ý)
```bash
sudo apt install redis-server -y
```

📌 Chạy Redis ở chế độ nền (daemon mode), giúp nó hoạt động liên tục
```bash
sudo redis-server --daemonize yes
```
📌 Kiểm tra Redis đã hoạt động hay chưa
```bash
redis-cli ping
```
✅ Nếu thành công, sẽ trả về `PONG`

---
<p></p>
<p></p>
<p></p>

# 🪟 Dành cho Windows
#### 1️⃣ Cài đặt Ubuntu: Mở `Microsoft Store`, tìm kiếm `Ubuntu`, sau đó tải và cài đặt phiên bản `Ubuntu 20.04.6 LTS`.
<p align="center">
  <img src="image/ubuntu.png" alt="Ubuntu" />
 </p>

#### 2️⃣ Bật `Windows Subsystem for Linux`: Mở `Start Menu`, tìm `Turn Windows features on or off`, sau đó kéo xuống và tích chọn `Windows Subsystem for Linux`. Nhấn `OK` để hoàn tất.

<p align="center">
  <img src="image/WSL.png" alt="WSL" />
</p>

#### 3️⃣ Tạo tài khoản người dùng trong WSL: Mở `Ubuntu` vừa cài đặt, đợi quá trình thiết lập hoàn tất, sau đó nhập `username` và `password` để tạo tài khoản người dùng.
<p align="center">
  <img src="image/create_ubuntu_account.png" alt="Create Ubuntu account" />
</p>

## ⚠️ Khi lần đầu chạy code dự án trên Windows, cần mở một terminal WSL và thực hiện các lệnh sau để khởi chạy và kiểm tra Redis

📌 Cập nhật danh sách gói để đảm bảo cài đặt phiên bản mới nhất
```bash
sudo apt update
```

📌 Cài đặt Redis Server mà không cần xác nhận thủ công (`-y` tự động đồng ý)
```bash
sudo apt install redis-server -y
```

📌 Chạy Redis ở chế độ nền (daemon mode), giúp nó hoạt động liên tục
```bash
sudo redis-server --daemonize yes
```
📌 Kiểm tra Redis đã hoạt động hay chưa
```bash
redis-cli ping
```
✅ Nếu thành công, nó sẽ trả về `PONG`





