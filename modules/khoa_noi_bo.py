"""Gắn khoá nội bộ vào mọi request gửi tới backend của chính hệ thống.

Từ 11/12/2026 API backend khoá theo vai trò (backend/src/middleware/
chinh-sach-truy-cap.middleware.ts). Máy AI và các script không có tài khoản đăng
nhập, nên chúng tự giới thiệu bằng header ``X-Service-Key`` = INTERNAL_API_KEY
trong modules/.env. Backend chỉ nhận khoá này khi kết nối đến từ chính máy này.

Vì sao vá ``requests`` một chỗ thay vì sửa từng lệnh gọi: có khoảng 15 chỗ gọi
API rải trong storage/, enroll/ và scripts/. Sửa từng chỗ thì chỗ nào sót sẽ chỉ
lộ ra khi đúng tính năng đó chạy (lưu video, ghi danh, đồng bộ người lạ…) —
nhận 401 và lặng lẽ mất dữ liệu. Vá ở đây thì mọi lệnh gọi tới backend đều có
khoá, kể cả lệnh viết thêm sau này.

Chỉ gắn khoá khi URL bắt đầu bằng địa chỉ backend — ảnh Cloudinary hay máy chủ
AI không bao giờ nhận được nó.

Dùng: gọi ``gan_khoa_noi_bo()`` SAU ``load_dotenv``.
"""

import os

import requests

_da_gan = False


def gan_khoa_noi_bo() -> bool:
    """Trả về True nếu đã gắn (hoặc đã gắn từ trước)."""
    global _da_gan
    if _da_gan:
        return True

    khoa = os.getenv("INTERNAL_API_KEY")
    if not khoa:
        print("[khoa_noi_bo] Thiếu INTERNAL_API_KEY trong modules/.env — gọi API backend sẽ bị từ chối (401).")
        return False

    goc = (os.getenv("NEXT_PUBLIC_API_BASE_URL") or "http://127.0.0.1:8081/api").rstrip("/")
    tien_to = tuple({goc, "http://127.0.0.1:8081/api", "http://localhost:8081/api"})

    request_goc = requests.sessions.Session.request

    def request(self, method, url, *args, **kwargs):
        if isinstance(url, str) and url.startswith(tien_to):
            headers = dict(kwargs.get("headers") or {})
            headers.setdefault("X-Service-Key", khoa)
            kwargs["headers"] = headers
        return request_goc(self, method, url, *args, **kwargs)

    requests.sessions.Session.request = request
    _da_gan = True
    return True
