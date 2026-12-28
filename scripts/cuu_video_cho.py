"""Cứu các đoạn video kẹt trong videos_pending/ vì quá cỡ Cloudinary (413).

Bối cảnh (1/10/2026): Cloudinary gói miễn phí từ chối video trên 100 MB. Đoạn
quay 1080p mp4v dài 5 phút ra 110–206 MB nên bị từ chối; máy AI chuyển file sang
videos_pending/ và XOÁ bản ghi video tạo dở. Vì không còn bản ghi để ghép nên
scripts/backfill-videos.js (ghép file với bản ghi sẵn có) không dùng được.

Script này, với mỗi file mang mã camera trong tên
(segment_YYYYMMDD_HHMMSS_<camera_id>_<n>.mp4):
  1. nén lại về 1280x720, H.264, với tốc độ khung hình THẬT (file cũ khai cứng 10 khung/
     giây trong khi chỉ quay được 6–7, nên phát nhanh hơn thật) — 130 MB còn ~40 MB;
  2. tải lên Cloudinary (H.264 phát thẳng được, không cần chuyển mã thêm);
  3. tạo bản ghi video (POST /videos) với giờ bắt đầu lấy từ tên file, giờ kết
     thúc lấy từ lúc file được đóng (mtime), rồi gắn video_url;
  4. chuyển file gốc sang videos_pending/da_cuu/ — KHÔNG xoá.

Danh sách người xuất hiện trong các đoạn này đã mất (chỉ nằm trong bộ nhớ lúc
quay), nên video cứu lại không có lịch sử xuất hiện đi kèm.

    python scripts/cuu_video_cho.py                        # xem trước
    python scripts/cuu_video_cho.py --apply                # làm thật
    python scripts/cuu_video_cho.py --dir videos --apply   # file MỒ CÔI trong videos/

File mồ côi trong videos/: đoạn đang xếp hàng tải lên thì máy AI bị khởi động lại
(29/9/2026 có 42 file như vậy, phần lớn vì hàng đợi tắc do các đoạn 413 thử lại).
File nào đã có bản ghi video (cùng camera, giờ bắt đầu lệch ≤ 3 giây) thì bỏ qua,
không tải trùng; file sửa trong 10 phút gần đây cũng bỏ qua — có thể đang ghi.
"""
import argparse
import os
import re
import shutil
import sys
import tempfile
import time
from datetime import datetime, timezone

import cv2
import requests

GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, GOC)
from dotenv import load_dotenv  # noqa: E402

load_dotenv(os.path.join(GOC, "modules", ".env"))
load_dotenv(os.path.join(GOC, ".env"))
# API backend khoá theo vai trò từ 11/12/2026: gắn khoá nội bộ cho requests.
from modules.khoa_noi_bo import gan_khoa_noi_bo  # noqa: E402

gan_khoa_noi_bo()
import cloudinary  # noqa: E402
import cloudinary.api  # noqa: E402
import cloudinary.uploader  # noqa: E402

API = os.getenv("NEXT_PUBLIC_API_BASE_URL", "http://127.0.0.1:8081/api")
THU_MUC = os.path.join(GOC, os.getenv("PENDING_DIR", "videos_pending"))
DA_CUU = os.path.join(GOC, os.getenv("PENDING_DIR", "videos_pending"), "da_cuu")
TEN = re.compile(r"^segment_(\d{8}_\d{6})_([0-9a-f]{24})_\d+\.mp4$")
RONG_TOI_DA = 1280
GIOI_HAN = 95 * 1024 * 1024


def iso(ts):
    return datetime.fromtimestamp(ts, timezone.utc).isoformat().replace("+00:00", "Z")


def nen_lai(src, dst, fps):
    cap = cv2.VideoCapture(src)
    w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    if w > RONG_TOI_DA:
        h, w = int(round(h * RONG_TOI_DA / w)), RONG_TOI_DA
    w, h = w - w % 2, h - h % 2
    # H.264: nhỏ bằng nửa mp4v và trình duyệt phát thẳng được (xem RECORD_CODEC
    # trong modules/storage/main.py). Không mở được thì lùi về mp4v.
    out = cv2.VideoWriter(dst, cv2.VideoWriter_fourcc(*"avc1"), fps, (w, h))
    if not out.isOpened():
        out = cv2.VideoWriter(dst, cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
    n = 0
    while True:
        ok, f = cap.read()
        if not ok:
            break
        if f.shape[1] != w or f.shape[0] != h:
            f = cv2.resize(f, (w, h), interpolation=cv2.INTER_AREA)
        out.write(f)
        n += 1
    out.release()
    cap.release()
    return n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--dir", help="thư mục chứa file (mặc định videos_pending)")
    a = ap.parse_args()
    global THU_MUC
    if a.dir:
        THU_MUC = os.path.join(GOC, a.dir)

    # Bản ghi video đã có, để không tải trùng: (camera_id, giờ bắt đầu).
    da_co = []
    trang = 1
    while True:
        d = requests.get(f"{API}/videos", params={"page": trang, "limit": 500}, timeout=30).json()
        for v in d.get("data", []):
            try:
                t = datetime.fromisoformat(v["start_time"].replace("Z", "+00:00")).timestamp()
                da_co.append((str((v.get("camera") or {}).get("camera_id")), t))
            except Exception:
                pass
        if trang * 500 >= d.get("total", 0):
            break
        trang += 1

    cams = {c["_id"]: c for c in requests.get(f"{API}/cameras", params={"limit": 100}, timeout=10).json()["data"]}

    viec, bo_qua = [], []
    for ten in sorted(os.listdir(THU_MUC)):
        p = os.path.join(THU_MUC, ten)
        if not ten.endswith(".mp4") or not os.path.isfile(p):
            continue
        m = TEN.match(ten)
        cap = cv2.VideoCapture(p)
        so_khung = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        cap.release()
        if not so_khung:
            bo_qua.append((ten, "file rỗng, không có khung hình"))
            continue
        if not m:
            bo_qua.append((ten, "tên không có mã camera"))
            continue
        cam = cams.get(m.group(2))
        if not cam:
            bo_qua.append((ten, f"camera {m.group(2)} không còn trong CSDL"))
            continue
        bat_dau = datetime.strptime(m.group(1), "%Y%m%d_%H%M%S").timestamp()   # giờ máy
        ket_thuc = os.path.getmtime(p)
        if time.time() - ket_thuc < 600:
            bo_qua.append((ten, "vừa ghi trong 10 phút — có thể đang quay/tải"))
            continue
        if any(c == m.group(2) and abs(t - bat_dau) <= 3 for c, t in da_co):
            bo_qua.append((ten, "đã có bản ghi video trên web"))
            continue
        giay = ket_thuc - bat_dau
        if not (1 < giay < 3600):
            bo_qua.append((ten, f"không suy ra được thời lượng ({giay:.0f}s)"))
            continue
        viec.append(dict(ten=ten, path=p, cam=cam, bat_dau=bat_dau, ket_thuc=ket_thuc,
                         fps=round(min(30.0, max(1.0, so_khung / giay)), 2), so_khung=so_khung))

    for v in viec:
        print(f"✔ {v['ten']}  {v['cam']['camera_code']}  {os.path.getsize(v['path'])/1e6:.0f} MB  "
              f"{datetime.fromtimestamp(v['bat_dau']):%d/%m %H:%M:%S}  {v['ket_thuc']-v['bat_dau']:.0f}s  "
              f"{v['so_khung']} khung -> {v['fps']} khung/giây thật")
    for ten, ly_do in bo_qua:
        print(f"✘ {ten}: {ly_do}")

    if not a.apply:
        print(f"\nXem trước: {len(viec)} file sẽ được cứu, {len(bo_qua)} bỏ qua. Thêm --apply để làm thật.")
        return

    try:
        u = cloudinary.api.usage()
        print(f"\nCloudinary đang dùng: {u.get('storage', {}).get('usage', 0)/1e9:.2f} GB lưu trữ, "
              f"{u.get('credits', {}).get('used_percent', '?')}% hạn mức tháng")
    except Exception as e:
        print(f"⚠️ Không đọc được hạn mức Cloudinary: {e}")

    os.makedirs(DA_CUU, exist_ok=True)
    tmp = tempfile.mkdtemp()
    xong = 0
    for v in viec:
        dst = os.path.join(tmp, v["ten"])
        try:
            n = nen_lai(v["path"], dst, v["fps"])
            co = os.path.getsize(dst)
            if co > GIOI_HAN:
                print(f"✘ {v['ten']}: nén rồi vẫn {co/1e6:.0f} MB — bỏ qua")
                continue
            fc = int(cv2.VideoCapture(dst).get(cv2.CAP_PROP_FOURCC))
            if "".join(chr((fc >> 8 * i) & 0xFF) for i in range(4)).lower() in ("avc1", "h264"):
                r = cloudinary.uploader.upload(dst, resource_type="video")
                url = r["secure_url"]
            else:
                r = cloudinary.uploader.upload(dst, resource_type="video",
                                               eager=[{"video_codec": "h264", "format": "mp4"}], eager_async=True)
                eager = (r.get("eager") or [{}])[0]
                url = eager.get("secure_url") or r["secure_url"].replace("/upload/", "/upload/vc_h264/")

            tao = requests.post(f"{API}/videos", json={
                "start_time": iso(v["bat_dau"]), "end_time": iso(v["ket_thuc"]),
                "camera": {"camera_id": v["cam"]["_id"]},
            }, timeout=15)
            tao.raise_for_status()
            vid = tao.json()["data"]["_id"]
            gan = requests.put(f"{API}/videos/{vid}/metadata", json={
                "video_url": url, "video_bytes": r.get("bytes", co), "person_list": [],
                "end_time": iso(v["ket_thuc"]),
            }, timeout=30)
            if not (200 <= gan.status_code < 300):
                requests.delete(f"{API}/videos/{vid}", timeout=10)
                raise RuntimeError(f"gắn video_url hỏng: HTTP {gan.status_code} {gan.text[:200]}")

            shutil.move(v["path"], os.path.join(DA_CUU, v["ten"]))
            xong += 1
            print(f"✅ {v['ten']}: {n} khung, {co/1e6:.0f} MB -> {tao.json()['data'].get('video_code', vid)}")
        except Exception as e:
            print(f"✘ {v['ten']}: {e}")
        finally:
            if os.path.exists(dst):
                os.remove(dst)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"\nĐã cứu {xong}/{len(viec)} file. File gốc nằm trong {DA_CUU} — xoá khi đã xem lại.")


if __name__ == "__main__":
    main()
