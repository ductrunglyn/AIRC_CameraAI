"""Giả lập MẤT KẾT NỐI camera mạng và đo thời gian phát hiện / phục hồi (KPI 2).

Chạy ĐÚNG vòng quay của hệ thống (modules/storage/main.record_video và
_reconnect_loop) với một camera IP giả lập phát MJPEG qua HTTP trên máy này.
Hình phát ra là hình tổng hợp (sọc màu + số khung), KHÔNG có khuôn mặt thật nào.

Để phép thử không đụng vào hệ thống đang chạy, chỉ thay bốn chỗ:
  - nhận diện      -> trả về "không có ai" (không sinh bản ghi, không quay video)
  - Redis          -> bộ nhớ tạm trong tiến trình (vẫn ghi lại lúc xoá khung hình)
  - nạp lại tiến trình AI (os._exit) -> chỉ GHI LẠI là đã định nạp lại
  - đo lại sơ đồ camera USB (mở lần lượt từng webcam) -> chỉ GHI LẠI là đã định đo

Hai kiểu mất kết nối:
  dong  camera khởi động lại / dịch vụ phát bị tắt: đóng kết nối, từ chối kết nối mới
  treo  mất điện, đứt cáp, Wi-Fi rớt: không phản hồi gì nữa, kết nối cũ im lặng

Đo cho mỗi lần:
  phát hiện  = từ lúc cắt tới lúc hệ thống chuyển sang "đang nối lại" (giao diện
               báo mất kết nối, khung hình trong Redis bị xoá)
  phục hồi   = từ lúc camera có lại tới khung hình MỚI đầu tiên được xử lý

Chạy:
  python scripts/kpi/thu-mat-ket-noi.py                  # mặc định: 3 lần mỗi kiểu, mất 20 s, + 1 lần mất 150 s
  python scripts/kpi/thu-mat-ket-noi.py --lan 5 --mat 30
  python scripts/kpi/thu-mat-ket-noi.py --bo-dai          # bỏ phép mất lâu (150 s)
"""
import argparse
import json
import os
import socket
import statistics
import sys
import threading
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

GOC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, GOC)

from modules.storage import main as sm  # noqa: E402  (đặt OPENCV_FFMPEG_CAPTURE_OPTIONS trước cv2)

import cv2  # noqa: E402
import numpy as np  # noqa: E402

KET_QUA = os.path.join(GOC, "state", "bo_thu", "ket-qua")


# ---------------------------------------------------------------------------
# Camera IP giả lập
# ---------------------------------------------------------------------------

def _tao_khung(n=30, w=640, h=360):
    out = []
    for i in range(n):
        img = np.zeros((h, w, 3), np.uint8)
        img[:, :, 0] = np.linspace(0, 255, w, dtype=np.uint8)[None, :]
        img[:, :, 1] = (i * 8) % 256
        cv2.putText(img, f"CAMERA GIA LAP  #{i:02d}", (30, h // 2), cv2.FONT_HERSHEY_SIMPLEX,
                    1.1, (255, 255, 255), 2, cv2.LINE_AA)
        out.append(cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes())
    return out


class CameraGiaLap:
    """Camera IP phát MJPEG qua HTTP. Đổi trạng thái bằng dat_che_do()."""

    def __init__(self, fps=10):
        self.fps = fps
        self.khung = _tao_khung()
        self.che_do = "chay"
        self.the_he = 0               # tăng mỗi lần đổi chế độ: kết nối cũ biết mà dừng
        self.cong = self._cong_trong()
        self.server = None
        self._lock = threading.Lock()
        self._mo()

    @staticmethod
    def _cong_trong():
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        p = s.getsockname()[1]
        s.close()
        return p

    @property
    def url(self):
        return f"http://127.0.0.1:{self.cong}/video.mjpg"

    def _handler(self):
        cam = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                the_he = cam.the_he
                if cam.che_do == "treo":
                    # Kết nối tới được (nhân hệ điều hành bắt tay TCP) nhưng không bao
                    # giờ có trả lời — y như camera mất điện sau một bộ chuyển mạch.
                    while cam.che_do == "treo":
                        time.sleep(0.1)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
                self.send_header("Cache-Control", "no-cache")
                self.end_headers()
                i = 0
                try:
                    while True:
                        if cam.the_he != the_he:
                            if cam.che_do == "treo":
                                # Im lặng: không gửi gì, không đóng — tới khi camera có lại.
                                while cam.che_do == "treo":
                                    time.sleep(0.1)
                            return       # camera khởi động lại xong: phiên cũ không còn
                        jpg = cam.khung[i % len(cam.khung)]
                        self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\n"
                                         + f"Content-Length: {len(jpg)}\r\n\r\n".encode() + jpg + b"\r\n")
                        self.wfile.flush()
                        i += 1
                        time.sleep(1.0 / cam.fps)
                except (BrokenPipeError, ConnectionResetError, OSError):
                    return

        return H

    def _mo(self):
        ThreadingHTTPServer.allow_reuse_address = True
        self.server = ThreadingHTTPServer(("127.0.0.1", self.cong), self._handler())
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def _dong(self):
        if self.server:
            self.server.shutdown()
            self.server.server_close()
            self.server = None

    def dat_che_do(self, che_do):
        with self._lock:
            cu = self.che_do
            self.che_do = che_do
            self.the_he += 1
            if che_do == "dong":
                self._dong()                     # từ chối kết nối mới
            elif che_do == "chay" and cu == "dong":
                self._mo()

    def tat_han(self):
        self.che_do = "chay"
        self.the_he += 1
        self._dong()


# ---------------------------------------------------------------------------
# Thay thế những chỗ đụng ra ngoài
# ---------------------------------------------------------------------------

class RedisTam:
    def __init__(self):
        self.kho, self.xoa_luc = {}, {}

    def set(self, k, v, *a, **kw):
        self.kho[k] = v

    def get(self, k):
        return self.kho.get(k)

    def delete(self, *keys):
        for k in keys:
            self.kho.pop(k, None)
            self.xoa_luc[k] = time.time()


class GhiSuKien:
    def __init__(self):
        self.nap_lai = []          # các lần hệ thống ĐỊNH nạp lại cả tiến trình AI
        self.do_lai_usb = []       # các lần hệ thống ĐỊNH mở lần lượt các webcam USB để đo

    def nap_lai_tien_trinh(self, worker):
        self.nap_lai.append(time.time())
        return False

    def calibrate(self, *a, **kw):
        self.do_lai_usb.append(time.time())
        return {"status": "ok"}


def nhan_dien_gia(frame, worker):
    time.sleep(0.05)               # cỡ thời gian nhận diện một khung (p95 ~33 ms + tiền xử lý)
    return frame, []


# ---------------------------------------------------------------------------
# Một lần thử
# ---------------------------------------------------------------------------

def cho(dieu_kien, het_han):
    while time.time() < het_han:
        if dieu_kien():
            return time.time()
        time.sleep(0.02)
    return None


def mot_lan(che_do, giay_mat, gioi_han_phat_hien=400.0, gioi_han_phuc_hoi=180.0):
    cam = CameraGiaLap()
    redis_tam = RedisTam()
    su_kien = GhiSuKien()
    worker = None
    try:
        with mock.patch.object(sm, "redis_client", redis_tam), \
             mock.patch.object(sm, "detect_multi_task", nhan_dien_gia), \
             mock.patch.object(sm.static_regions, "ghi_neu_den_han", lambda *a, **k: None), \
             mock.patch.object(sm, "_nap_lai_tien_trinh", su_kien.nap_lai_tien_trinh), \
             mock.patch.object(sm.mac_cameras, "calibrate", su_kien.calibrate):

            # Mở y như start_recording của hệ thống (có trần thời gian cho nguồn mạng
            # từ 30/11/2026; bản cũ hơn mở trần trụi).
            mo = getattr(sm, "open_capture", None)
            cap = mo(cam.url) if mo else cv2.VideoCapture(cam.url, sm.capture_backend(cam.url))
            if not cap.isOpened():
                raise SystemExit("OpenCV không mở được camera giả lập — kiểm tra FFmpeg trong OpenCV.")
            worker = sm.CameraWorker("thu-mat-ket-noi", cam.url, camera_name="CAM999 - Gia lap")
            worker.cap, worker.running, worker.started_at = cap, True, time.time()
            q = sm.queue.Queue()
            worker.thread = threading.Thread(target=sm.record_video, args=(worker, q), daemon=True)
            worker.thread.start()

            if cho(lambda: worker.frames >= 20, time.time() + 30) is None:
                raise SystemExit("Camera giả lập không ra hình trong 30 giây.")

            khung_truoc_khi_cat = worker.frames
            t_cat = time.time()
            cam.dat_che_do(che_do)
            t_phat_hien = cho(lambda: worker.state == sm.RECONNECTING,
                              t_cat + max(gioi_han_phat_hien, giay_mat + 60))
            xoa = redis_tam.xoa_luc.get(worker.frame_key)

            # Giữ camera "mất" cho đủ thời gian, tính từ lúc cắt.
            con = t_cat + giay_mat - time.time()
            if con > 0:
                time.sleep(con)
            t_co_lai = time.time()
            cam.dat_che_do("chay")
            t_phuc_hoi = cho(lambda: worker.state == sm.RUNNING and (worker.last_frame_at or 0) > t_co_lai,
                             t_co_lai + gioi_han_phuc_hoi)

            return {
                "kieu": che_do,
                "giay_mat": giay_mat,
                "phat_hien_s": None if t_phat_hien is None else round(t_phat_hien - t_cat, 2),
                "phat_hien_truoc_khi_co_lai": t_phat_hien is not None and t_phat_hien <= t_co_lai,
                "xoa_khung_hinh": xoa is not None and xoa >= t_cat,
                "phuc_hoi_s": None if t_phuc_hoi is None else round(t_phuc_hoi - t_co_lai, 2),
                "lan_noi_lai": worker.reconnects,
                "khung_truoc_khi_cat": khung_truoc_khi_cat,
                "dinh_nap_lai_ca_may_ai": [round(t - t_cat, 1) for t in su_kien.nap_lai],
                "dinh_do_lai_webcam_usb": len(su_kien.do_lai_usb),
            }
    finally:
        if worker is not None:
            worker.running = False
            if worker.thread:
                worker.thread.join(timeout=15)
            try:
                if worker.cap:
                    worker.cap.release()
            except Exception:
                pass
        cam.tat_han()


def tom_tat(ds, khoa):
    xs = [r[khoa] for r in ds if r[khoa] is not None]
    if not xs:
        return "không đo được"
    if len(xs) == 1:
        return f"{xs[0]:.1f} s"
    return f"trung vị {statistics.median(xs):.1f} s, lớn nhất {max(xs):.1f} s"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lan", type=int, default=3, help="số lần thử mỗi kiểu mất kết nối ngắn")
    ap.add_argument("--mat", type=float, default=20.0, help="mất kết nối ngắn bao nhiêu giây")
    ap.add_argument("--dai", type=float, default=150.0,
                    help="mất kết nối dài bao nhiêu giây (vượt CAMERA_STUCK_RESTART = 120 s)")
    ap.add_argument("--bo-dai", action="store_true", help="bỏ phép thử mất kết nối dài")
    ap.add_argument("--kieu", nargs="*", default=["dong", "treo"], choices=["dong", "treo"])
    a = ap.parse_args()

    print(f"Ngưỡng của hệ thống: hụt {sm.READ_FAIL_LIMIT} lần đọc liên tiếp"
          + (f" hoặc hụt liền {sm.CAMERA_LOST_SECONDS:.0f} s" if hasattr(sm, "CAMERA_LOST_SECONDS") else "")
          + f" = mất kết nối, thử nối lại mỗi {sm.RECONNECT_DELAY:.0f} s, "
          f"nạp lại tiến trình sau {sm.CAMERA_STUCK_RESTART:.0f} s"
          + (f", trần đọc camera mạng {sm.NETWORK_READ_TIMEOUT_MS / 1000:.0f} s." if hasattr(sm, "NETWORK_READ_TIMEOUT_MS") else "."))
    print(f"Tuỳ chọn FFmpeg: {os.environ.get('OPENCV_FFMPEG_CAPTURE_OPTIONS')}\n")

    ket_qua = []
    ke_hoach = [(k, a.mat) for k in a.kieu for _ in range(a.lan)]
    if not a.bo_dai:
        ke_hoach += [(k, a.dai) for k in a.kieu]
    for i, (k, s) in enumerate(ke_hoach, 1):
        print(f"--- Lần {i}/{len(ke_hoach)}: kiểu '{k}', mất {s:.0f} s")
        r = mot_lan(k, s)
        print("    " + json.dumps(r, ensure_ascii=False))
        ket_qua.append(r)

    print("\n=== TÓM TẮT ===")
    for k in a.kieu:
        for s in sorted({r["giay_mat"] for r in ket_qua if r["kieu"] == k}):
            ds = [r for r in ket_qua if r["kieu"] == k and r["giay_mat"] == s]
            nap = sum(1 for r in ds if r["dinh_nap_lai_ca_may_ai"])
            print(f"{k:5s} mất {s:4.0f} s ({len(ds)} lần): phát hiện {tom_tat(ds, 'phat_hien_s')}; "
                  f"phục hồi {tom_tat(ds, 'phuc_hoi_s')}; "
                  f"xoá khung hình cũ {sum(r['xoa_khung_hinh'] for r in ds)}/{len(ds)}; "
                  f"định nạp lại cả máy AI {nap}/{len(ds)}; "
                  f"định đo lại webcam USB {sum(r['dinh_do_lai_webcam_usb'] for r in ds)} lần")

    os.makedirs(KET_QUA, exist_ok=True)
    p = os.path.join(KET_QUA, f"mat-ket-noi-{datetime.now():%Y%m%d-%H%M%S}.json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump({
            "luc": datetime.now().isoformat(timespec="seconds"),
            "nguong": {"READ_FAIL_LIMIT": sm.READ_FAIL_LIMIT, "RECONNECT_DELAY": sm.RECONNECT_DELAY,
                       "CAMERA_STUCK_RESTART": sm.CAMERA_STUCK_RESTART,
                       "CAMERA_LOST_SECONDS": getattr(sm, "CAMERA_LOST_SECONDS", None),
                       "NETWORK_READ_TIMEOUT_MS": getattr(sm, "NETWORK_READ_TIMEOUT_MS", None),
                       "NETWORK_OPEN_TIMEOUT_MS": getattr(sm, "NETWORK_OPEN_TIMEOUT_MS", None),
                       "OPENCV_FFMPEG_CAPTURE_OPTIONS": os.environ.get("OPENCV_FFMPEG_CAPTURE_OPTIONS")},
            "ket_qua": ket_qua,
        }, f, ensure_ascii=False, indent=1)
    print(f"\nĐã lưu: {os.path.relpath(p, GOC)}")


if __name__ == "__main__":
    main()
