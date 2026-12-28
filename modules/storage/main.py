import os
import socket
import sys
import warnings
from urllib.parse import urlparse

# Force FFmpeg (OpenCV backend) to use TCP for RTSP and give up after ~7s instead of
# hanging ~30s on unreachable/public cameras. Must be set before cv2.VideoCapture is
# called. Newer FFmpeg uses `timeout` (microseconds); older used `stimeout`.
os.environ.setdefault(
    "OPENCV_FFMPEG_CAPTURE_OPTIONS",
    "rtsp_transport;tcp|timeout;7000000|stimeout;7000000",
)


"""Cấu hình khung XEM TRỰC TIẾP (chỉ ảnh đẩy vào Redis cho trang Watch Stream).

Không đụng tới ghi hình — file video có giới hạn riêng (RECORD_MAX_WIDTH, xem
dưới) — và `detect_multi_task(frame)` vẫn phân tích trên khung gốc.

Mặc định của cv2.imencode(".jpg", ...) là chất lượng 95 -> khoảng 470 KB mỗi
khung ở 1920x1080, tức ~70 Mbps khi phát ~19 fps. Xem từ xa qua tunnel sẽ nghẽn.
Thu nhỏ còn 1280 và hạ chất lượng xuống 70 giảm được khoảng 5-6 lần.

Chỉnh bằng biến môi trường nếu muốn nét hơn: STREAM_MAX_WIDTH=0 để giữ nguyên
kích thước, STREAM_JPEG_QUALITY=95 để giữ chất lượng cũ.
"""
STREAM_MAX_WIDTH = int(os.environ.get("STREAM_MAX_WIDTH", "1280"))
STREAM_JPEG_QUALITY = int(os.environ.get("STREAM_JPEG_QUALITY", "70"))


# Vẽ khung và tên lên luồng xem trực tiếp.
#
# Ngưỡng VẼ thấp hơn ngưỡng LƯU có chủ ý: trên màn hình thà khoanh nhầm còn hơn bỏ
# sót người, còn ảnh lưu vào lịch sử thì ngược lại — một tấm rác nằm lại vĩnh viễn.
# Vì vậy khung xanh trên màn hình KHÔNG đồng nghĩa với việc ảnh đó được lưu.
#
# Đặt VE_KHUNG_LEN_LUONG=false nếu muốn xem hình mộc.
VE_KHUNG_LEN_LUONG = os.environ.get("VE_KHUNG_LEN_LUONG", "true").lower() != "false"


def encode_preview(frame):
    """Nén một khung để phát trực tiếp. Trả về bytes JPEG, hoặc None nếu lỗi."""
    preview = frame
    height, width = frame.shape[:2]
    if STREAM_MAX_WIDTH and width > STREAM_MAX_WIDTH:
        scale = STREAM_MAX_WIDTH / float(width)
        preview = cv2.resize(
            frame,
            (STREAM_MAX_WIDTH, max(1, int(height * scale))),
            interpolation=cv2.INTER_AREA,
        )
    ok, buf = cv2.imencode(".jpg", preview, [int(cv2.IMWRITE_JPEG_QUALITY), STREAM_JPEG_QUALITY])
    return buf.tobytes() if ok else None


from . import mac_cameras


def capture_backend(source):
    """Chọn backend OpenCV phù hợp với loại nguồn.

    Webcam nội bộ được truyền vào dưới dạng SỐ NGUYÊN (chỉ số thiết bị).
    CAP_FFMPEG chỉ đọc được file và luồng mạng — nó KHÔNG mở được webcam, nên
    trên macOS phải dùng AVFoundation, còn Linux/Windows để OpenCV tự chọn.
    RTSP và file video thì vẫn dùng FFmpeg như trước.
    """
    if isinstance(source, int):
        if sys.platform == "darwin":
            return cv2.CAP_AVFOUNDATION
        return cv2.CAP_ANY
    return cv2.CAP_FFMPEG


# Camera MẠNG bị treo (mất điện, đứt cáp, Wi-Fi rớt) không đóng kết nối, nên
# cap.read() không trả False ngay mà ngồi chờ. "timeout" trong
# OPENCV_FFMPEG_CAPTURE_OPTIONS không có tác dụng với mọi giao thức, và OpenCV tự
# đặt trần 30 giây cho mỗi lần đọc. Đo 30/11/2026 bằng scripts/kpi/thu-mat-ket-noi.py:
# camera giả lập treo thì giao diện giữ khung hình cuối 31 giây mới báo mất kết nối.
# Đặt thẳng trần của OpenCV, áp dụng cho mọi giao thức FFmpeg (RTSP, HTTP...).
NETWORK_OPEN_TIMEOUT_MS = int(os.environ.get("CAMERA_OPEN_TIMEOUT_MS", "7000"))
NETWORK_READ_TIMEOUT_MS = int(os.environ.get("CAMERA_READ_TIMEOUT_MS", "5000"))


def la_nguon_cuc_bo(connection_string):
    """Webcam/USB cắm thẳng vào máy (chỉ số thiết bị), khác với camera mạng hay file."""
    return str(connection_string).strip().isdigit()


def open_capture(source):
    """Mở một nguồn đã qua normalize_source, kèm trần thời gian cho nguồn mạng."""
    backend = capture_backend(source)
    if isinstance(source, str) and backend == cv2.CAP_FFMPEG:
        return cv2.VideoCapture(source, backend, [
            cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, NETWORK_OPEN_TIMEOUT_MS,
            cv2.CAP_PROP_READ_TIMEOUT_MSEC, NETWORK_READ_TIMEOUT_MS,
        ])
    return cv2.VideoCapture(source, backend)


def normalize_source(connection_string):
    """Chuỗi toàn chữ số ("0", "1") nghĩa là chỉ số webcam -> trả về int.

    Con số trong cơ sở dữ liệu là SỐ LOGIC do người dùng quy ước (0 = webcam tích
    hợp của máy chủ, 1 trở đi = camera USB cắm ngoài). AVFoundation lại đánh số
    theo thứ tự nó dò ra thiết bị, thường không trùng. mac_cameras dịch giúp; xem
    phần đầu tệp đó để biết vì sao không ghim số vật lý thẳng vào cấu hình.
    """
    s = str(connection_string).strip()
    if s.isdigit():
        return mac_cameras.resolve_index(int(s))
    return connection_string


def probe_tcp(url, timeout=5):
    """Quick reachability check on the stream host:port.

    Returns (ok, message). Lets us fail fast with a clear reason instead of
    letting cv2.VideoCapture block for ~30s when a camera/port is unreachable.
    Only meaningful for network URLs (rtsp/http); local files/webcam indexes pass.
    """
    parsed = urlparse(str(url))
    if parsed.scheme not in ("rtsp", "rtsps", "http", "https"):
        return True, "local source"
    host = parsed.hostname
    port = parsed.port or (554 if parsed.scheme.startswith("rtsp") else 80)
    if not host:
        return True, "no host to probe"
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True, f"{host}:{port} reachable"
    except OSError as e:
        return False, f"Cannot reach {host}:{port} ({e}). Kiểm tra port-forward/NAT hoặc URL."


import requests
warnings.simplefilter("ignore")
warnings.filterwarnings(
    "ignore",
    message="SymbolDatabase.GetPrototype() is deprecated.*",
    module="google.protobuf.symbol_database"
)

import contextlib
import cv2
import os
import time
import queue
import shutil
import threading
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import json
import mediapipe as mp
from datetime import datetime, timezone
import redis
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv

from ..multi_task import config
from ..multi_task import face_tracker
from ..multi_task import static_regions
from ..multi_task.multi_task_model_v3 import multy_task_model, load_models, reset_tracker
from .person_data import group_unique_actions_by_person, transform_data, dang_luu_duoc
from .id_assignment import assign_unknown_ids

env_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../.env'))
load_dotenv(dotenv_path=env_path)

# Phải nạp SAU load_dotenv: greeting đọc NEXT_PUBLIC_API_BASE_URL và các biến
# GREETING_* ngay lúc import, đặt lên đầu file thì toàn bộ đều là None.
from . import greeting

# Base URL của API Backend
NEXT_PUBLIC_API_BASE_URL = os.getenv("NEXT_PUBLIC_API_BASE_URL")

# Cấu hình Cloudinary
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
)

# Redis setup
redis_client = redis.StrictRedis(host="localhost", port=6379, db=0)

# Cấu hình chung
AUTO_CLEANUP = True
VIDEO_DIR = r"videos"
os.makedirs(VIDEO_DIR, exist_ok=True)

# Chỉ upload lên Cloudinary những đoạn CÓ phát hiện người.
# Camera chạy liên tục sinh ~360 đoạn/giờ, mỗi đoạn 1,6-2 MB -> ~600 MB/giờ, đủ
# lấp 25 GB gói Cloudinary miễn phí trong khoảng 42 giờ. Phần lớn số đó là cảnh
# trống không có giá trị xem lại.
UPLOAD_ONLY_WITH_PERSON = os.getenv("UPLOAD_ONLY_WITH_PERSON", "true").lower() != "false"

# Cách cắt đoạn video.
#   "event" (mặc định) — chỉ quay khi phát hiện người, đóng lại sau khi vắng người
#                        EVENT_IDLE_SECONDS giây. Độ dài mỗi đoạn khác nhau.
#   "fixed"            — cắt đều mỗi SEGMENT_SECONDS giây như cách cũ.
SEGMENT_MODE = os.getenv("SEGMENT_MODE", "event").lower()
SEGMENT_SECONDS = int(os.getenv("SEGMENT_SECONDS", "60"))
# Vắng người bao nhiêu giây thì ĐÓNG đoạn quay.
#
# Trước là 5 giây — người bước ra khỏi khung một nhịp rồi quay lại là đã thành hai
# video. Đo ngày 26/8/2026: một người qua lại trong hai phút sinh ra nhiều video
# gần như trùng nội dung. 15 giây gộp được những lần ra vào ngắn mà vẫn không kéo
# dài đoạn quay vô ích khi phòng đã thật sự trống.
EVENT_IDLE_SECONDS = float(os.getenv("EVENT_IDLE_SECONDS", "15"))
EVENT_MAX_SECONDS = int(os.getenv("EVENT_MAX_SECONDS", "300"))
# Đoạn ngắn hơn ngần này giây mà KHÔNG nhận ra người nào thì bỏ, không upload.
#
# Một con mèo đi qua hay bóng nắng lay động cũng mở đoạn quay; đóng lại sau vài
# giây là ra một video 3-4 giây chẳng ai xem, nhưng vẫn tốn dung lượng Cloudinary
# (giới hạn thật của hệ thống này) và đẩy những đoạn có người xuống dưới danh sách.
# Đoạn NGẮN NHƯNG CÓ NGƯỜI thì vẫn giữ: người đi nhanh qua camera vẫn là dữ liệu thật.
EVENT_MIN_SECONDS = float(os.getenv("EVENT_MIN_SECONDS", "5"))
EVENT_PREROLL_SECONDS = float(os.getenv("EVENT_PREROLL_SECONDS", "2"))

# GIỚI HẠN CỠ FILE VIDEO.
#
# Cloudinary gói miễn phí từ chối mọi video trên 100 MB (413 Request Entity Too
# Large). CAM005 quay 1920x1080 bằng mp4v ra ~3,5 Mbps, nên người đứng liên tục
# trước camera đủ EVENT_MAX_SECONDS (300 s) là ra đoạn 110–206 MB: từ 18/8 tới
# 29/9/2026 có 18 đoạn như vậy bị kẹt lại trong videos_pending/.
#
# Hai lớp chặn:
#   RECORD_MAX_WIDTH — file video ghi ở bề ngang tối đa chừng này (mặc định 1280,
#     tức 720p). Chỉ áp cho file XEM LẠI; nhận diện và cắt ảnh khuôn mặt vẫn dùng
#     khung gốc. 1080p -> 720p nhỏ đi ~2,25 lần: 300 s còn ~58 MB, và tốn ít hạn
#     mức Cloudinary hơn hẳn. Đặt 0 để giữ nguyên độ phân giải gốc.
#   SEGMENT_MAX_MB — file chạm ngưỡng này thì đóng đoạn, đoạn sau mở tiếp ngay
#     (người vẫn đứng đó). Chặn cứng cho mọi camera, kể cả camera 4K sau này.
RECORD_MAX_WIDTH = int(os.getenv("RECORD_MAX_WIDTH", "1280"))
SEGMENT_MAX_MB = float(os.getenv("SEGMENT_MAX_MB", "90"))

# Mã nén của file video: H.264 (avc1) thay cho mp4v.
#
# Đường tải lên Cloudinary từ máy này chỉ đạt ~0,75 Mbps (đo 1/10/2026). Ở 720p,
# mp4v ra 1,17 Mbps — người đứng liên tục là sinh dữ liệu NHANH HƠN tải lên được,
# hàng đợi cứ thế dồn. H.264 trên cùng cảnh CAM005: 0,55 Mbps (20 MB/300 s, nhỏ
# bằng nửa), ghi 1,0 ms/khung (mp4v 2,3 ms — macOS nén bằng phần cứng), chất lượng
# nhìn không khác. Và trình duyệt phát thẳng được H.264, nên KHÔNG cần Cloudinary
# chuyển mã thêm một bản (bản chuyển mã chiếm thêm dung lượng lưu trữ).
# Máy nào không mở được avc1 thì tự lùi về mp4v (xem mo_writer).
RECORD_CODEC = os.getenv("RECORD_CODEC", "avc1")

# Số lần thử lại khi upload Cloudinary hỏng (mạng chập chờn, hết hạn mức...).
UPLOAD_RETRIES = int(os.getenv("UPLOAD_RETRIES", "3"))

# Thời gian tối đa chờ upload nốt các đoạn tồn đọng lúc dừng quay.
UPLOAD_DRAIN_SECONDS = float(os.getenv("UPLOAD_DRAIN_SECONDS", "60"))

# Chỉ quay và lưu khi có NGƯỜI. Chế độ quay theo chuyển động (con vật, vật thể)
# đã bỏ hẳn ngày 2/10/2026 theo yêu cầu người dùng: những đoạn đó không ai xem,
# chỉ tốn hạn mức Cloudinary (1077/2083 video là "chỉ có chuyển động").

# Nơi giữ những đoạn upload hỏng hẳn. KHÔNG xoá chúng: file còn thì
# scripts/backfill-videos.js còn cứu lại được, xoá rồi là mất vĩnh viễn.
PENDING_DIR = os.getenv("PENDING_DIR", "videos_pending")
os.makedirs(PENDING_DIR, exist_ok=True)

# Công tắc bật/tắt từng phần của mô hình AI, đổi được lúc đang chạy qua /features.
# Mặc định: chỉ nhận diện khuôn mặt. Nhận diện hành động (MediaPipe Pose + LSTM)
# và xử lý khung người đều tắt vì tốn nhiều thời gian xử lý mỗi khung hình.
# "greet": chào bằng giọng nói khi nhận ra người đã có trong CSDL. Phụ thuộc vào
# "face" — tắt nhận diện khuôn mặt thì không còn tên để chào.
ai_features = {
    "face": True,
    "person": False,
    "action": False,
    "greet": True,
}
ai_features_lock = threading.Lock()


# Các camera đang quay, tra theo camera_id. Cần biết để KHÔNG mở lại thiết bị khi
# kiểm tra tình trạng: webcam/RTSP đang bị chiếm sẽ mở thất bại và bị báo "không
# hoạt động" dù thực tế nó đang chạy tốt.
_workers = {}
_workers_lock = threading.RLock()

# Bộ nhớ đệm ngắn cho kết quả kiểm tra, tránh mở lại luồng RTSP liên tục khi
# nhiều tab cùng hỏi.
_probe_cache = {}
_probe_cache_lock = threading.Lock()
PROBE_TTL = 20  # giây


# Nhiều camera cùng nhận diện một lúc, nhưng mô hình thì DÙNG CHUNG.
#
# MediaPipe Pose giữ trạng thái bên trong và KHÔNG an toàn khi gọi từ nhiều luồng.
# Nhưng nó chỉ được dùng ở nhánh nhận diện HÀNH ĐỘNG, còn YOLO chỉ chạy khi bật
# khung người. Ở cấu hình thường ngày — chỉ bật nhận diện khuôn mặt — cả hai đều
# không được đụng tới, mà đường khuôn mặt (SCRFD + ArcFace) là hai phiên ONNX,
# vốn gọi song song được.
#
# Nên khoá này chỉ siết khi THẬT SỰ cần. Siết cả những lúc không cần thì ba camera
# phải xếp hàng vô ích: đo được 4,9 fps mỗi camera trong khi máy mới dùng hết 103%
# trên 800% CPU — chậm mà không hề tiết kiệm gì.
_infer_lock = threading.Lock()

# Trần tốc độ xử lý mỗi camera. Không có trần thì camera nào cũng cố chạy hết sức
# và giành hết lượt của các camera còn lại.
CAMERA_TARGET_FPS = float(os.environ.get("CAMERA_TARGET_FPS", "10"))

# Đọc hụt liên tiếp bao nhiêu lần thì coi là MẤT KẾT NỐI.
#
# Rút dây webcam ra thì cap.read() trả về False mãi mãi chứ không ném lỗi. Vòng
# lặp cũ chỉ ngủ 50 ms rồi thử lại, nên: camera vẫn nằm trong danh sách "đang
# quay" (giao diện báo Online), khung hình cuối vẫn nằm trong Redis (hình đứng
# im nhìn y như đang phát), và thiết bị không bao giờ được nhả. Đúng ba triệu
# chứng đã gặp.
READ_FAIL_LIMIT = int(os.environ.get("CAMERA_READ_FAIL_LIMIT", "25"))

# ...hoặc chuỗi hụt đã kéo dài chừng này giây. Đếm số lần hụt thì đúng với webcam
# (mỗi lần hụt trả về ngay, 25 lần ~1,3 giây), nhưng camera mạng treo thì MỖI lần
# đọc đã chờ hết NETWORK_READ_TIMEOUT_MS — đếm đủ 25 lần là quá lâu.
CAMERA_LOST_SECONDS = float(os.environ.get("CAMERA_LOST_SECONDS", "3"))

# Cắm lại thì bao lâu thử nối lại một lần.
RECONNECT_DELAY = float(os.environ.get("CAMERA_RECONNECT_DELAY", "3"))

RUNNING, RECONNECTING = "running", "reconnecting"


class CameraWorker:
    """Một camera đang quay: luồng đọc hình, bộ bám vết và cửa sổ hành động riêng.

    VÌ SAO MỖI CAMERA PHẢI CÓ BỘ BÁM VẾT RIÊNG
    Bộ bám vết gán mã cho từng khuôn mặt trong cảnh và giữ mã đó qua các khung
    hình. Dùng chung một bộ cho nhiều camera thì người ở phòng A và người ở phòng
    B rơi vào cùng một không gian mã: hai người khác nhau bị coi là một, và tên đã
    chốt ở camera này đắp sang người ở camera kia. Cửa sổ hành động cũng vậy.
    """

    def __init__(self, camera_id, connection_string, is_main=False, camera_name=None):
        from ..enroll import devices

        self.camera_id = str(camera_id)
        self.connection_string = connection_string
        self.camera_name = camera_name or self.camera_id
        # camera_name có dạng "CAM001 - HUB-iMac"; mã camera là phần trước dấu gạch.
        self.camera_code = self.camera_name.split(" - ")[0].strip().upper()
        self.is_main = bool(is_main)
        # Vùng loa: camera cắm thẳng vào máy chủ dùng chung loa máy chủ nên lời
        # chào gộp lại; camera IP có (hoặc sẽ có) bộ loa riêng nên chào độc lập.
        self.audio_group, self.speak_local = devices.speaker_group(
            self.camera_code, connection_string
        )
        self.cap = None
        self.thread = None
        self.running = False
        self.state = RUNNING
        self.disconnected_at = None
        self.reconnects = 0
        self.started_at = None
        self.frames = 0
        self.last_frame_at = None
        self.last_error = None
        self.tracker = face_tracker.FaceTracker()
        self.buffer_window = []

    @property
    def frame_key(self):
        return f"latest_frame:{self.camera_id}"

    def as_dict(self):
        return {
            "camera_id": self.camera_id,
            "camera_name": self.camera_name,
            "connection_string": self.connection_string,
            "is_main": self.is_main,
            "camera_code": self.camera_code,
            "audio_group": self.audio_group,
            "speak_local": self.speak_local,
            "running": self.running,
            "state": self.state,
            "connected": self.state == RUNNING,
            "disconnected_at": self.disconnected_at,
            "reconnects": self.reconnects,
            "frames": self.frames,
            "started_at": self.started_at,
            "last_frame_at": self.last_frame_at,
            "last_error": self.last_error,
        }


def running_cameras():
    with _workers_lock:
        return [w.as_dict() for w in _workers.values()]


def main_worker():
    """Camera chính đang chạy, nếu có. Chào hỏi và luồng xem trực tiếp bám vào nó."""
    with _workers_lock:
        for w in _workers.values():
            if w.is_main:
                return w
        return None


def is_streaming(connection_string=None, camera_id=None):
    """Nguồn này có camera nào đang quay không.

    Dùng để không mở lại thiết bị đang bận — mở lại sẽ thất bại và bị hiểu nhầm
    thành camera hỏng.
    """
    with _workers_lock:
        for w in _workers.values():
            if w.state != RUNNING:
                # Mất kết nối thì KHÔNG được báo là đang phát, nếu không giao diện
                # cứ hiện Online với một khung hình chết cứng.
                continue
            if camera_id is not None and w.camera_id == str(camera_id):
                return True
            if connection_string is not None and str(w.connection_string) == str(connection_string):
                return True
        return False


def set_main_camera(camera_id):
    """Chuyển vai trò camera chính sang camera khác NGAY, không cần khởi động lại.

    Thiếu hàm này thì đổi camera chính trên web chẳng có tác dụng gì cho tới lần
    khởi động máy chủ AI kế tiếp: tiếng chào vẫn theo camera cũ, và trang xem trực
    tiếp vẫn lấy hình camera cũ. Đã gặp đúng vậy lúc thử.
    """
    camera_id = str(camera_id) if camera_id else None
    with _workers_lock:
        found = None
        for w in _workers.values():
            w.is_main = (w.camera_id == camera_id)
            if w.is_main:
                found = w
    # Khoá "latest_frame" là bản sao của camera chính. Không xoá thì trang nào còn
    # đọc khoá cũ sẽ giữ nguyên khung hình cuối của camera cũ, đứng im mà nhìn như
    # đang phát.
    try:
        redis_client.delete("latest_frame")
    except Exception:
        pass
    return found.as_dict() if found else None


def rename_camera(camera_id, camera_name):
    """Đổi tên/mã của camera ĐANG CHẠY, không phải dừng quay.

    Backend gọi sau khi dồn mã camera (xoá CAM004 thì CAM005 thành CAM004). Mã
    camera quyết định vùng loa (ENROLL_AUDIO_MAP, CAMERA_SPEAKER_MAP viết theo mã)
    nên tính lại cả vùng loa, y như lúc bật camera.
    """
    from ..enroll import devices

    with _workers_lock:
        w = _workers.get(str(camera_id))
        if not w or not camera_name:
            return None
        w.camera_name = camera_name
        w.camera_code = camera_name.split(" - ")[0].strip().upper()
        w.audio_group, w.speak_local = devices.speaker_group(w.camera_code, w.connection_string)
        return w.as_dict()


def streaming_camera_id(connection_string):
    """camera_id đang giữ thiết bị này, hoặc None. Dùng để dừng ĐÚNG một camera."""
    with _workers_lock:
        for w in _workers.values():
            if str(w.connection_string) == str(connection_string):
                return w.camera_id
        return None


# ---------------------------------------------------------------------------
# Thiết bị đang bị phiên lấy dữ liệu khuôn mặt GIỮ
#
# Hộp thoại lấy dữ liệu khuôn mặt tạm dừng luồng giám sát của một camera để tự mở
# nó (xem trước, rồi quay). Luồng canh gác thì cứ mỗi CAMERA_WATCH_INTERVAL giây
# bật lại MỌI camera không đang phát — không có sổ này, nó sẽ mở tranh đúng thiết
# bị hộp thoại đang dùng. Máy dò (probe_cameras) cũng vậy: mở thử một thiết bị
# đang bị giữ sẽ thất bại và báo camera hỏng nhầm.
# ---------------------------------------------------------------------------
_thiet_bi_giu = set()
_thiet_bi_lock = threading.Lock()
_danh_thuc_canh_gac = threading.Event()


def giu_thiet_bi(connection_string):
    with _thiet_bi_lock:
        _thiet_bi_giu.add(str(connection_string))


def tra_thiet_bi(connection_string):
    """Nhả thiết bị và đánh thức luồng canh gác để bật lại luồng giám sát NGAY,
    khỏi phải chờ tới vòng kiểm tra kế tiếp."""
    with _thiet_bi_lock:
        _thiet_bi_giu.discard(str(connection_string))
    _danh_thuc_canh_gac.set()


def dang_bi_giu(connection_string):
    with _thiet_bi_lock:
        return str(connection_string) in _thiet_bi_giu


def any_recording():
    with _workers_lock:
        return bool(_workers)


def get_ai_features():
    with ai_features_lock:
        return dict(ai_features)


class TinhNangDaKhoa(Exception):
    """Yêu cầu bật một tính năng đã bị khoá ở mã nguồn."""


def tinh_nang_bi_khoa():
    return ["action"] if config.PHAN_TICH_HANH_VI_DA_DUNG else []


def set_ai_features(updates):
    """Cập nhật công tắc. Chỉ nhận 4 khoá hợp lệ, giá trị ép về bool.

    Bật một tính năng đã khoá (phân tích hành vi) thì ném TinhNangDaKhoa và KHÔNG
    đổi gì cả — kể cả những khoá hợp lệ đi kèm trong cùng yêu cầu, để bên gọi
    không tưởng nhầm là đã bật được một phần.
    """
    for key in tinh_nang_bi_khoa():
        if updates.get(key):
            raise TinhNangDaKhoa(
                "Phân tích hành vi đã dừng theo phạm vi được duyệt (KPI 2) và bị khoá "
                "trong mã nguồn (modules/multi_task/config.py: PHAN_TICH_HANH_VI_DA_DUNG)."
            )
    with ai_features_lock:
        for key in ("face", "person", "action", "greet"):
            if key in updates and updates[key] is not None:
                ai_features[key] = bool(updates[key])
        # Nhận diện hành động cần khung người để cắt ảnh, nên bật action thì
        # phải xử lý khung người kèm theo.
        if ai_features["action"]:
            ai_features["person"] = True
        return dict(ai_features)

current_frame = None
video_queue = queue.Queue()
# Một luồng upload duy nhất phục vụ mọi camera. Tạo lúc camera đầu tiên bật.
upload_thread = None

# models = load_models()
try:
    model_face_person, model_face_id, class_face_id, lstm_classifier, device = load_models()
    LABELS = config.LABELS_ACTION
    MODELS_READY = True
except Exception as e:
    # Trước đây chỉ `print(e)`. Hỏng ở đây là mất TOÀN BỘ nhận diện, nhưng máy chủ
    # vẫn khởi động, /features vẫn trả 200, camera vẫn phát hình — nhìn từ ngoài
    # y hệt lúc chạy tốt. Ngày 14/8 nó im lặng như vậy suốt nhiều giờ, chỉ lộ ra
    # qua một dòng "invalid low watermark ratio 1.4" lẫn giữa log khởi động.
    # Giờ phải hét lên và in đủ traceback.
    import traceback

    MODELS_READY = False
    print("\n" + "=" * 78)
    print("❌❌❌ KHÔNG NẠP ĐƯỢC MÔ HÌNH AI — NHẬN DIỆN SẼ KHÔNG HOẠT ĐỘNG ❌❌❌")
    print(f"Nguyên nhân: {e}")
    print("=" * 78)
    traceback.print_exc()
    print("=" * 78 + "\n")

# MediaPipe Pose chỉ phục vụ phân tích hành vi; đã dừng thì không dựng (bớt RAM).
pose_detector = None if config.PHAN_TICH_HANH_VI_DA_DUNG else mp.solutions.pose.Pose(
    min_detection_confidence=0.5, min_tracking_confidence=0.5
)
mp_to_coco_map = config.MP_TO_COCO_MAP

def chi_giu_mat_da_chot(person_infos):
    """Lọc ra những khuôn mặt ĐÃ CHỐT danh tính để đưa vào lịch sử xuất hiện.

    VÌ SAO PHẢI LỌC
    Khi bộ bám vết chưa đủ phiếu, nhãn của nó là "..." — đúng chữ "Face..." người
    dùng thấy trên màn hình. Nhưng `query_person_by_name` lùi mọi tên không tra
    được về bản ghi giữ chỗ "Unknown", nên những khuôn mặt còn đang đoán dở vẫn
    được ghi vào lịch sử, đội lốt người lạ. Đo ngày 25/8/2026: 445 bản ghi
    "Unknown" trong CSDL, lẫn cả người lạ thật lẫn mặt chưa kịp chốt.

    Chốt rồi thì gồm CẢ hai loại — người có tên và người lạ thật (Unknown). Đó
    đúng là hai thứ hệ thống hiển thị tên lên màn hình và dùng để chào.

    KHÔNG lọc trên đường quyết định quay video: một khuôn mặt chưa chốt vẫn là một
    người đang đứng đó, vẫn phải quay.
    """
    return [p for p in (person_infos or []) if p.get("settled")]


def detect_multi_task(frame, worker):
    """Nhận diện một khung hình của MỘT camera.

    Nhận `worker` chứ không dùng biến toàn cục: bộ bám vết và cửa sổ hành động là
    của riêng camera đó. Suy luận đi qua khoá chung vì mô hình dùng chung và
    MediaPipe không an toàn khi gọi song song.
    """
    try:
        features = get_ai_features()
        if config.PHAN_TICH_HANH_VI_DA_DUNG:
            features["action"] = False      # lưới cuối: đã khoá thì không khung nào chạy hành vi
        # Chỉ xếp hàng khi nhánh dùng MediaPipe/YOLO được bật.
        can_khoa = features["action"] or features["person"]
        with (_infer_lock if can_khoa else contextlib.nullcontext()):
            out, name_f_e_list, face_boxes, name_action_list, person_boxes, person_infos, announcements = (
                multy_task_model(
                    frame,
                    model_face_person,
                    model_face_id,
                    class_face_id,
                    pose_detector,
                    lstm_classifier,
                    LABELS,
                    mp_to_coco_map,
                    worker.buffer_window,
                    device,
                    run_faceid_emotionid=features["face"],
                    run_action=features["action"],
                    run_person=features["person"],
                    tracker=worker.tracker,
                    observe_enroll=worker.is_main,
                    # Sổ tay vùng tĩnh riêng của camera này. Mỗi camera nhìn một
                    # cảnh khác nhau nên chỗ cố định cũng khác nhau.
                    so_tay_vung_tinh=static_regions.lay_so_tay(worker.camera_id),
                )
            )

        # Chào bằng giọng nói. `announcements` là những người VỪA được chốt danh
        # tính trong khung hình này — mỗi người vào phòng sinh đúng một mục. Trước
        # đây chỗ này đẩy cả person_infos mỗi khung hình rồi để phần chào hỏi tự
        # chống dội bằng đếm lần và hẹn giờ, nên tên nhấp nháy là chào loạn.
        # Người được nhận ra ở BẤT KỲ camera nào cũng được chào, nhưng chào Ở ĐÂU
        # thì theo VÙNG LOA của camera đó: các webcam cắm thẳng vào máy chủ chia
        # nhau một bộ loa nên lời chào của chúng gộp thành một câu, còn camera IP
        # có bộ loa riêng ở phòng khác thì chào độc lập, không phải chờ và cũng
        # không đọc tên người ở phòng bên.
        if announcements and features.get("greet") and features["face"]:
            if greeting.GREETING_SOURCE != "main" or worker.is_main:
                greeting.notify_tracks(
                    announcements,
                    camera_id=worker.camera_id,
                    group=worker.audio_group,
                    speak_local=worker.speak_local,
                )

        return out, person_infos
    except Exception as e:
        print(f"❌ Lỗi trong hàm detect_multi_task: {str(e)}")
        return None, None

# Kẹt bao lâu (giây) thì coi là OpenCV hỏng hẳn, phải nạp lại tiến trình.
CAMERA_STUCK_RESTART = float(os.environ.get("CAMERA_STUCK_RESTART", "120"))
# Hai lần nạp lại phải cách nhau ít nhất chừng này, để một camera hỏng vĩnh viễn
# không biến máy chủ thành vòng khởi động lại bất tận.
RESTART_COOLDOWN = float(os.environ.get("CAMERA_RESTART_COOLDOWN", "600"))
_lan_nap_lai_cuoi = 0.0
_nap_lai_lock = threading.Lock()


def _nap_lai_tien_trinh(worker):
    """Nạp lại chính tiến trình này khi OpenCV không mở lại nổi camera.

    VÌ SAO PHẢI DÙNG ĐẾN CÁCH NẶNG NÀY
    Đã đo ngày 18/8/2026 bằng một phép thử rút/cắm có đối chứng: danh sách thiết
    bị của AVFoundation KHÔNG hề đóng băng — cả bốn cách liệt kê đều bắt đúng lúc
    rút (3→2) và lúc cắm lại (2→3) ngay trong một tiến trình sống lâu. Nhưng
    `cv2.VideoCapture` trong tiến trình ĐÃ CHẠY LÂU thì không mở lại được thiết bị
    vừa cắm, trong khi một tiến trình mới mở được ngay. Chỗ hỏng nằm trong bộ đọc
    AVFoundation của OpenCV, không nằm ở macOS và cũng không nằm ở mã của dự án.

    Không sửa được từ bên ngoài, nên cách phục hồi duy nhất chắc chắn hoạt động là
    bắt đầu lại bằng một tiến trình mới. launchd (qua scripts/ai_supervisor.py) bật
    lại ngay, tổng cộng khoảng 30 giây và cả ba camera lên lại — đo thật, ba lần.

    Đây là giải pháp thay thế cho một khiếm khuyết của thư viện, KHÔNG phải cách
    làm đúng. Cách làm đúng là tách mỗi camera ra một tiến trình con riêng, lúc đó
    một camera hỏng chỉ cần nạp lại tiến trình của nó. Chưa làm.
    """
    global _lan_nap_lai_cuoi
    with _nap_lai_lock:
        con_lai = RESTART_COOLDOWN - (time.time() - _lan_nap_lai_cuoi)
        if con_lai > 0:
            return False
        _lan_nap_lai_cuoi = time.time()

    print(f"♻️ {worker.camera_name}: thiết bị đã cắm lại nhưng OpenCV không mở nổi "
          f"sau {CAMERA_STUCK_RESTART:.0f}s. Nạp lại máy chủ AI để lấy tiến trình mới.")
    try:
        stop_recording()
    except Exception:
        pass
    # os._exit chứ không phải sys.exit: sys.exit chỉ ném ngoại lệ trong luồng đang
    # gọi, mà đây là luồng phụ — uvicorn sẽ nuốt nó và tiến trình sống tiếp.
    import os as _os
    _os._exit(17)


def _device_present(worker):
    """Thiết bị của camera này còn cắm không — hỏi macOS, KHÔNG mở thử.

    Mở thử để kiểm tra là cách chậm và bẩn: mỗi lần mở hụt tốn hàng giây, mà mở
    được thì lại chiếm thiết bị của chính luồng sắp nối lại.
    """
    if not la_nguon_cuc_bo(worker.connection_string):
        return True          # RTSP/file: cứ thử mở, không có danh sách nào để tra
    try:
        so_thiet_bi = len(mac_cameras.list_devices(force=True))
    except Exception:
        return True
    return int(worker.connection_string) < so_thiet_bi


def _reconnect_loop(worker):
    """Nhả thiết bị rồi chờ cắm lại. Trả về cap mới, hoặc None nếu bị yêu cầu dừng."""
    worker.state = RECONNECTING
    worker.disconnected_at = time.time()
    cuc_bo = la_nguon_cuc_bo(worker.connection_string)
    print(f"🔌 Mất kết nối camera {worker.camera_name} — "
          + ("đang chờ cắm lại..." if cuc_bo else "đang thử nối lại..."))

    try:
        if worker.cap:
            worker.cap.release()
    except Exception:
        pass
    worker.cap = None

    # Xoá khung hình để giao diện biết là mất hình, thay vì đứng ở khung cuối cùng.
    for key in (worker.frame_key,) + (("latest_frame",) if worker.is_main else ()):
        try:
            redis_client.delete(key)
        except Exception:
            pass
    with _probe_cache_lock:
        _probe_cache.pop(str(worker.connection_string), None)

    lan = 0
    while worker.running:
        time.sleep(RECONNECT_DELAY)
        lan += 1
        if not _device_present(worker):
            if lan % 10 == 1:
                print(f"⏳ {worker.camera_name}: chưa thấy thiết bị, vẫn đang chờ.")
            continue

        # Rút một camera ra làm các số của OpenCV xê dịch, nên phải đo lại trước
        # khi mở — nếu không sẽ mở đúng số cũ nhưng là máy khác.
        #
        # CHỈ với webcam cắm thẳng. Camera mạng không có số nào để xê dịch, mà đo
        # lại thì phải mở lần lượt MỌI webcam USB — đang quay mà bị mở là hỏng.
        if cuc_bo:
            try:
                if not mac_cameras.is_calibrated():
                    mac_cameras.calibrate()
            except Exception as e:
                print(f"⚠️ Không đo lại được sơ đồ camera: {e}")

        source = normalize_source(worker.connection_string)
        try:
            cap = open_capture(source)
        except Exception:
            cap = None
        if cap and cap.isOpened():
            ok, _f = cap.read()
            if ok:
                worker.state = RUNNING
                worker.disconnected_at = None
                worker.reconnects += 1
                worker.cap = cap
                # Cảnh đã khác hẳn sau khi cắm lại; giữ mã bám vết cũ thì người
                # mới bước vào lại đội tên người lúc trước.
                try:
                    worker.tracker.reset()
                except Exception:
                    pass
                print(f"✅ Đã nối lại camera {worker.camera_name} (lần thứ {worker.reconnects}).")
                return cap
        if cap:
            cap.release()
        if lan % 10 == 1:
            print(f"⏳ {worker.camera_name}: "
                  + ("thấy thiết bị nhưng chưa mở được, thử tiếp." if cuc_bo
                     else "camera mạng chưa trả lời, thử tiếp."))

        # Thiết bị CÓ mặt mà mở mãi không được thì không phải chuyện chờ thêm sẽ
        # xong — đó là OpenCV đã hỏng trong tiến trình này.
        #
        # CHỈ với webcam cắm thẳng: lỗi đó nằm ở bộ đọc AVFoundation. Camera mạng
        # "mở không được" nghĩa là camera đang tắt hoặc mất mạng — trước 30/11/2026
        # nó cũng bị coi là "kẹt", nên một camera IP tắt quá 120 giây làm cả máy AI
        # nạp lại, kéo theo mọi camera khác mất hình (scripts/kpi/thu-mat-ket-noi.py).
        ket_bao_lau = time.time() - (worker.disconnected_at or time.time())
        if cuc_bo and ket_bao_lau >= CAMERA_STUCK_RESTART:
            _nap_lai_tien_trinh(worker)
    return None


def co_ghi(width, height):
    """Cỡ khung của FILE VIDEO: thu về bề ngang RECORD_MAX_WIDTH, giữ tỉ lệ, số chẵn
    (mp4v/YUV420 cần cạnh chẵn)."""
    if RECORD_MAX_WIDTH and width > RECORD_MAX_WIDTH:
        height = int(round(height * RECORD_MAX_WIDTH / width))
        width = RECORD_MAX_WIDTH
    return width - width % 2, height - height % 2


def mo_writer(path, fps, size):
    """Mở VideoWriter bằng RECORD_CODEC, lùi về mp4v nếu không mở được."""
    for cc in dict.fromkeys((RECORD_CODEC, "mp4v")):
        w = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*cc), fps, size)
        if w.isOpened():
            return w
        w.release()
        print(f"⚠️ Không mở được bộ nén {cc}, thử mã khác")
    return cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"mp4v"), fps, size)


def la_h264(path):
    """File đã là H.264 chưa (để khỏi bắt Cloudinary chuyển mã thêm một bản)."""
    try:
        cap = cv2.VideoCapture(path)
        cc = int(cap.get(cv2.CAP_PROP_FOURCC))
        cap.release()
        return "".join(chr((cc >> 8 * i) & 0xFF) for i in range(4)).lower() in ("avc1", "h264", "x264")
    except Exception:
        return False


def tai_video_len(path):
    """Tải một file video lên Cloudinary. Trả về (phản hồi, đường dẫn phát được).

    H.264 thì dùng thẳng bản gốc. mp4v (máy không có avc1, hoặc file cũ) thì nhờ
    Cloudinary chuyển sẵn sang H.264 NGAY khi nhận (eager): trước đây dùng f_auto
    chuyển lúc có người xem ĐẦU TIÊN, và người đó chỉ thấy 2–3 giây đầu trong lúc
    Cloudinary còn đang chuyển — 13/14 video mới bị như vậy (đo 30/9/2026)."""
    if la_h264(path):
        r = cloudinary.uploader.upload(path, resource_type="video")
        return r, r["secure_url"]
    r = cloudinary.uploader.upload(path, resource_type="video",
                                   eager=[{"video_codec": "h264", "format": "mp4"}], eager_async=True)
    eager = (r.get("eager") or [{}])[0]
    return r, eager.get("secure_url") or r["secure_url"].replace("/upload/", "/upload/vc_h264/")


def qua_co(path, so_khung, moi=30):
    """File đang ghi đã chạm SEGMENT_MAX_MB chưa. Chỉ hỏi đĩa mỗi `moi` khung."""
    if not SEGMENT_MAX_MB or not path or so_khung % moi:
        return False
    try:
        return os.path.getsize(path) >= SEGMENT_MAX_MB * 1024 * 1024
    except OSError:
        return False


def record_video(worker, video_queue, duration=10):
    """Quay theo SỰ KIỆN thay vì cắt cứng mỗi 10 giây.

    Cách cũ cắt đều 10 giây một đoạn bất kể có ai hay không, nên chạy liên tục
    sinh ~360 bản ghi `videos` mỗi giờ mà phần lớn là cảnh trống — đoạn nào không
    có người thì sau đó lại phải xoá cả file lẫn bản ghi.

    Giờ chỉ mở đoạn khi THẬT SỰ phát hiện người, và đóng lại sau EVENT_IDLE_SECONDS
    giây không thấy ai nữa. Độ dài mỗi đoạn vì thế thay đổi theo thực tế: người
    đứng nói chuyện 3 phút thì ra một đoạn 3 phút, đi ngang qua thì ra một đoạn
    vài giây. Bản ghi trong CSDL cũng chỉ sinh ra khi đoạn bắt đầu, nên không còn
    bản ghi rỗng nào.

    Có đệm PRE-ROLL vài giây: giữ sẵn các khung hình ngay trước lúc phát hiện, để
    đoạn video bắt đầu từ lúc người đó đang bước vào chứ không phải lúc mô hình
    kịp nhận ra.
    """
    try:
        cap = worker.cap
        camera_id = worker.camera_id
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        # Tốc độ khung hình KHAI cho file video = tốc độ vòng quay ĐO ĐƯỢC.
        #
        # Trước 30/9/2026 khai cứng 10 khung/giây, trong khi vòng quay (đọc camera +
        # nhận diện) thực tế chỉ đạt 6–7 khung/giây. File vì thế phát NHANH hơn
        # thật 1,4–1,6 lần: 276 giây quay ra video 170 giây, người đi lại như tua
        # nhanh, và mốc "người này xuất hiện ở giây thứ N" không khớp với video.
        # Đo bằng trung bình trượt khoảng cách giữa các khung; 10 chỉ là giá trị
        # khởi đầu cho tới khi đo được.
        approximate_fps = 10.0
        fps_do = None
        khung_truoc = None
        headers = {"Content-Type": "application/json"}

        index = 0
        out = None
        start_iso = None
        video_path = None
        data_person_infos = []
        event_started = 0.0
        last_seen = 0.0

        preroll = deque(maxlen=max(1, int(approximate_fps * EVENT_PREROLL_SECONDS)))

        def ghi(writer, img):
            """Ghi một khung vào file, đưa về ĐÚNG cỡ đã khai cho writer.

            Lệch cỡ dù một điểm ảnh là cv2.VideoWriter lặng lẽ bỏ khung đó —
            không báo lỗi, file chỉ ngắn đi."""
            w, h = co_ghi(width, height)
            if img.shape[1] != w or img.shape[0] != h:
                img = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
            writer.write(img)

        def open_event():
            """Mở file cho đoạn mới. Trả về (start_iso, path, writer).

            KHÔNG tạo bản ghi trong CSDL ở đây. Trước đây bản ghi được tạo ngay lúc
            mở đoạn để lấy sẵn `video_id`, nhưng như vậy mỗi lần upload hỏng — hoặc
            chỉ cần tắt máy chủ giữa lúc đang quay — là để lại một dòng không có
            video, hiện lên Video List là "Không có sẵn". Giờ bản ghi chỉ sinh ra
            sau khi Cloudinary đã nhận video, nên mọi dòng trong danh sách đều xem
            lại được.
            """
            started_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
            # Tên file kèm mốc thời gian: chỉ dùng số thứ tự thì sau mỗi lần khởi
            # động lại index quay về 0 và ghi đè lên chính những đoạn đang chờ
            # upload dở của lần chạy trước.
            stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            path = os.path.join(VIDEO_DIR, f"segment_{stamp}_{camera_id}_{index}.mp4")
            fps_ghi = round(min(30.0, max(1.0, fps_do or approximate_fps)), 2)
            writer = mo_writer(path, fps_ghi, co_ghi(width, height))
            return started_at, path, writer

        def close_event():
            """Đóng đoạn đang quay và đẩy vào hàng đợi upload."""
            nonlocal out, start_iso, video_path, data_person_infos, index
            if out is None:
                return
            out.release()
            end_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
            seconds = time.time() - event_started
            print(f"⏹  Kết thúc đoạn {index}: {seconds:.0f}s, {len(data_person_infos)} khung có người")

            if seconds < EVENT_MIN_SECONDS and not data_person_infos:
                # Xoá luôn file: bỏ qua mà để lại trên đĩa thì thư mục videos/ đầy
                # dần bằng những đoạn không bao giờ ai dùng tới.
                print(f"   ↳ bỏ đoạn (ngắn hơn {EVENT_MIN_SECONDS:.0f}s và không có người)")
                try:
                    os.remove(video_path)
                except OSError:
                    pass
                out, start_iso, video_path = None, None, None
                data_person_infos = []
                index += 1
                return

            video_queue.put((start_iso, end_iso, video_path, data_person_infos, camera_id))
            out, start_iso, video_path = None, None, None
            data_person_infos = []
            index += 1

        print("🔍 Đang tải mô hình nhận diện...")
        print(
            f"🎬 Chế độ quay: {SEGMENT_MODE} "
            + (f"(cắt đều {SEGMENT_SECONDS}s)" if SEGMENT_MODE == "fixed"
               else f"(theo sự kiện, đóng sau {EVENT_IDLE_SECONDS}s vắng người, tối đa {EVENT_MAX_SECONDS}s)")
        )

        min_interval = 1.0 / CAMERA_TARGET_FPS if CAMERA_TARGET_FPS > 0 else 0.0
        read_fails = 0
        # Lúc BẮT ĐẦU lần đọc hụt đầu tiên của chuỗi hụt hiện tại. Tính từ lúc bắt
        # đầu đọc chứ không phải lúc có khung tốt cuối: một khung nhận diện chậm
        # (khởi động, tranh khoá) rồi hụt MỘT lần không được coi là mất kết nối.
        hut_tu = None
        while worker.running:
            loop_started = time.time()
            ret, frame = cap.read()
            if not ret:
                read_fails += 1
                if hut_tu is None:
                    hut_tu = loop_started
                if read_fails < READ_FAIL_LIMIT and time.time() - hut_tu < CAMERA_LOST_SECONDS:
                    time.sleep(0.05)
                    continue

                # Hụt quá nhiều lần liên tiếp = dây đã bị rút, hoặc luồng RTSP đã
                # đứt. Đóng đoạn đang quay để không mất, nhả thiết bị, xoá khung
                # hình khỏi Redis (nếu không, giao diện vẫn phát mãi khung cuối
                # cùng, nhìn hệt như camera còn sống), rồi chờ cắm lại.
                close_event()
                cap = _reconnect_loop(worker)
                read_fails = 0
                hut_tu = None
                if cap is None:
                    break            # đã bị yêu cầu dừng hẳn
                # Camera cắm lại có thể ở độ phân giải khác -> phải dựng lại writer.
                width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
                height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
                preroll.clear()
                continue
            read_fails = 0
            hut_tu = None

            frame_save, person_infos = detect_multi_task(frame, worker)
            now = time.time()
            worker.frames += 1
            worker.last_frame_at = now

            # Đo tốc độ vòng quay (xem ghi chú ở approximate_fps). Bỏ qua khoảng
            # hở bất thường (> 2 giây: mất kết nối, máy khựng) để một lần khựng
            # không kéo tụt con số của cả đoạn sau.
            if khung_truoc is not None:
                cach = now - khung_truoc
                if 0 < cach < 2.0:
                    tuc_thoi = 1.0 / cach
                    fps_do = tuc_thoi if fps_do is None else fps_do * 0.95 + tuc_thoi * 0.05
            khung_truoc = now

            # Sổ tay vùng tĩnh xuống đĩa định kỳ: khởi động lại mà quên hết thì
            # mảng tranh trên tường lại được coi là người trong 90 giây đầu, vừa
            # đủ sinh một bản ghi và một đoạn video rác.
            static_regions.ghi_neu_den_han()

            # Luồng xem trực tiếp dùng khung ĐÃ VẼ khung và tên.
            #
            # BA KHUNG HÌNH KHÁC NHAU đi ra từ một lần nhận diện, đừng nhầm lẫn:
            #
            #   frame       — khung SẠCH. Ghi vào file mp4, và làm ảnh gốc để CẮT
            #                 KHUÔN MẶT. Phải sạch: cắt mặt từ ảnh đã vẽ thì mọi
            #                 ảnh chân dung đều dính đường viền và chữ tên vắt ngang.
            #   frame_save  — bản SAO đã vẽ. Dùng cho xem trực tiếp và cho ảnh chụp
            #                 toàn khung trong lịch sử.
            #   preview     — bản nén nhỏ của một trong hai, đẩy vào Redis.
            #
            # `multy_task_model` vẽ lên `img.copy()` nên `frame` không bị đụng tới.
            #
            # Lùi về khung sạch khi `detect_multi_task` ném lỗi: lúc đó nó trả về
            # (None, None), mà đẩy None vào cv2.imencode là luồng xem đứng hình chứ
            # không báo lỗi gì.
            khung_xem = frame_save if (VE_KHUNG_LEN_LUONG and frame_save is not None) else frame
            frame_bytes = encode_preview(khung_xem)
            if frame_bytes:
                # Mỗi camera có khoá riêng để trang xem trực tiếp chọn được camera
                # nào. Camera chính ghi thêm vào khoá cũ "latest_frame" — phần giao
                # diện và các công cụ sẵn có vẫn đang đọc đúng khoá đó.
                redis_client.set(worker.frame_key, frame_bytes)
                if worker.is_main:
                    redis_client.set("latest_frame", frame_bytes)
                # App điện thoại (mobile/) tự dò mặt và nhận diện nên cần khung SẠCH.
                # Chỉ nén thêm khi có app đang xem: backend đặt khoá app_xem:<camera>
                # sống vài giây mỗi lần app xin khung. Không ai xem thì không tốn gì
                # ngoài một lệnh EXISTS.
                try:
                    if redis_client.exists(f"app_xem:{worker.camera_id}"):
                        sach = frame_bytes if khung_xem is frame else encode_preview(frame)
                        if sach:
                            redis_client.set(f"latest_raw:{worker.camera_id}", sach, ex=5)
                except Exception:
                    pass

            if SEGMENT_MODE == "fixed":
                # Chế độ cũ: cắt đều, giữ lại để quay về khi cần đối chiếu.
                if out is None:
                    start_iso, video_path, out = open_event()
                    event_started = now
                if person_infos:
                    mat_da_chot = chi_giu_mat_da_chot(person_infos)
                    if mat_da_chot:
                        data_person_infos.append({"image": frame_save, "clean": frame, "person_infos": mat_da_chot})
                ghi(out, frame)
                if now - event_started >= SEGMENT_SECONDS or qua_co(video_path, worker.frames):
                    close_event()
                continue

            # ----- Chế độ theo sự kiện: chỉ mở đoạn quay khi có NGƯỜI -----
            if person_infos:
                if out is None:
                    start_iso, video_path, out = open_event()
                    event_started = now
                    # Đổ phần đệm vào trước để thấy được lúc người đó bước vào.
                    for buffered in preroll:
                        ghi(out, buffered)
                    print(f"▶️  Bắt đầu đoạn {index} (có người)")
                last_seen = now

            if person_infos:
                mat_da_chot = chi_giu_mat_da_chot(person_infos)
                if mat_da_chot:
                    data_person_infos.append({"image": frame_save, "clean": frame, "person_infos": mat_da_chot})

            if out is not None:
                ghi(out, frame)
                # Vắng người đủ lâu, đoạn đã quá dài, hoặc file sắp vượt giới hạn
                # của Cloudinary -> đóng lại. Người còn đứng đó thì khung kế tiếp
                # mở ngay đoạn mới.
                if (now - last_seen >= EVENT_IDLE_SECONDS or now - event_started >= EVENT_MAX_SECONDS
                        or qua_co(video_path, worker.frames)):
                    close_event()
            else:
                # Chưa quay: chỉ giữ đệm, KHÔNG ghi gì ra đĩa.
                preroll.append(frame)

            # Giữ nhịp để các camera còn lại cũng có lượt dùng mô hình. Không có
            # đoạn này thì camera nào vào vòng trước sẽ giữ khoá suy luận gần như
            # liên tục và các camera kia đứng hình.
            spare = min_interval - (time.time() - loop_started)
            if spare > 0:
                time.sleep(spare)

        close_event()
    except Exception as e:
        import traceback
        print("❌ LỖI trong record_video")
        traceback.print_exc()
    

def upload_video(video_queue):
    try:
        print("🚀 Bắt đầu upload video...")
        while True:
            try:
                video_start_time, video_end_time, video_path, data_person_infos, cam_id = video_queue.get(
                    timeout=5
                )

                if video_path is None:
                    break

                uploaded = False
                try:
                    # Bỏ qua đoạn không có người.
                    if UPLOAD_ONLY_WITH_PERSON and not data_person_infos:
                        print(f"⏭️  Bỏ qua đoạn trống: {video_path}")
                        continue

                    # Gom nhóm TRƯỚC khi tải lên, để biết đoạn này có gì đáng lưu.
                    #
                    # Có khung hình "có người" chưa chắc đã có người: một mảng
                    # tranh trên tường cũng cho ra khung mặt, cũng chốt thành
                    # "Người lạ N", và trước đây cũng kéo theo cả một đoạn video.
                    # Sổ tay vùng tĩnh chặn phần lớn, nhưng nó cần 90 giây để học
                    # một chỗ mới — chỗ này là lưới đỡ cho quãng đó.
                    #
                    # Phải chặn TRƯỚC khi tải lên: xoá trên Cloudinary là vĩnh
                    # viễn, còn không tải lên thì chẳng mất gì.
                    frames_with_ids = assign_unknown_ids(data_person_infos)
                    grouped_result = group_unique_actions_by_person(frames_with_ids)
                    if not dang_luu_duoc(grouped_result):
                        print(f"⏭️  Bỏ đoạn không có khuôn mặt dùng được: {video_path}")
                        try:
                            os.remove(video_path)
                        except OSError:
                            pass
                        video_path = None
                        continue

                    # Tính các lượt xuất hiện TRƯỚC khi tải lên: chỉ lưu video có ít
                    # nhất một người được ghi lại. Lượt quá ngắn, hay "người lạ"
                    # không có lấy một khuôn mặt, bị transform_data bỏ — đoạn chỉ
                    # có những lượt đó thì video là "không có ai", không tải lên
                    # (2/10/2026: người dùng chỉ giữ video có người).
                    transformed_data, person_list = transform_data(
                        grouped_result, None, NEXT_PUBLIC_API_BASE_URL
                    )
                    if not transformed_data:
                        print(f"⏭️  Bỏ đoạn không có lượt người nào được ghi: {video_path}")
                        try:
                            os.remove(video_path)
                        except OSError:
                            pass
                        video_path = None
                        continue

                    # 1. Đưa lên Cloudinary TRƯỚC. Thử lại vài lần vì lỗi hay gặp
                    #    nhất là mạng chập chờn — hỏng một nhịp mà bỏ luôn thì mất
                    #    hẳn đoạn video đó.
                    cloudinary_response = None
                    last_error = None
                    for attempt in range(1, UPLOAD_RETRIES + 1):
                        try:
                            # H.264 tải thẳng; mp4v thì kèm chuyển mã sẵn (xem tai_video_len).
                            cloudinary_response, mp4_url = tai_video_len(video_path)
                            break
                        except Exception as e:
                            last_error = e
                            print(f"⚠️ Upload hỏng (lần {attempt}/{UPLOAD_RETRIES}): {e}")
                            if attempt < UPLOAD_RETRIES:
                                time.sleep(2 * attempt)

                    if cloudinary_response is None:
                        raise RuntimeError(f"Cloudinary từ chối sau {UPLOAD_RETRIES} lần: {last_error}")

                    uploaded = True

                    headers = {"Content-Type": "application/json"}

                    # 2. Có video rồi mới tạo bản ghi, kèm luôn mốc thời gian thật
                    #    của đoạn (start_time lấy từ lúc mở đoạn, không phải lúc
                    #    upload xong).
                    create_res = requests.post(
                        f"{NEXT_PUBLIC_API_BASE_URL}/videos",
                        json={
                            "start_time": video_start_time,
                            "end_time": video_end_time,
                            "camera": {"camera_id": cam_id},
                        },
                        headers=headers,
                        timeout=15,
                    )
                    if not (200 <= create_res.status_code < 300):
                        raise RuntimeError(
                            f"Không tạo được bản ghi video (HTTP {create_res.status_code}): {create_res.text}"
                        )
                    video_id = create_res.json()["data"]["_id"]

                    try:
                        for luot in transformed_data:
                            luot["video_id"] = video_id

                        data = {
                            "video_url": mp4_url,
                            # Kích thước thật để script dọn theo dung lượng biết xoá
                            # bao nhiêu là đủ, khỏi phải hỏi Cloudinary từng video.
                            "video_bytes": cloudinary_response.get("bytes", 0),
                            "person_list": person_list,
                            "end_time": video_end_time,
                        }
                        response = requests.put(
                            f"{NEXT_PUBLIC_API_BASE_URL}/videos/{video_id}/metadata",
                            json=data,
                            headers=headers,
                            timeout=30,
                        )
                        # Endpoint này trả 204 No Content khi thành công, nên phải
                        # nhận cả dải 2xx. Chỉ chấp nhận 200/201 là coi mọi lần
                        # lưu thành công thành thất bại rồi xoá bản ghi vừa tạo.
                        if not (200 <= response.status_code < 300):
                            raise RuntimeError(
                                f"Gắn video_url thất bại (HTTP {response.status_code}): {response.text}"
                            )

                        requests.post(
                            f"{NEXT_PUBLIC_API_BASE_URL}/person-appearances/many",
                            json=transformed_data,
                            headers=headers,
                            timeout=30,
                        )
                    except Exception:
                        # Bản ghi đã tạo nhưng chưa gắn được video_url -> xoá đi.
                        # Để lại chính là dòng "Không có sẵn" mà ta đang muốn diệt.
                        try:
                            requests.delete(f"{NEXT_PUBLIC_API_BASE_URL}/videos/{video_id}", timeout=10)
                            print(f"↩️  Đã xoá bản ghi {video_id} vì gắn metadata thất bại")
                        except Exception as e:
                            print(f"⚠️ Không xoá được bản ghi dở dang {video_id}: {e}")
                        raise

                    print(f"✅ Upload thành công: {video_path} → {mp4_url}")

                except Exception as e:
                    import traceback
                    print(f"❌ Lỗi xử lý đoạn {video_path}: {e}")
                    traceback.print_exc()

                finally:
                    # File chỉ được xoá khi đã lên Cloudinary an toàn. Hỏng thì
                    # chuyển sang videos_pending/ để backfill-videos.js cứu lại —
                    # trước đây xoá thẳng nên mỗi lần lỗi là mất luôn đoạn video.
                    if video_path and os.path.exists(video_path):
                        try:
                            if uploaded and AUTO_CLEANUP:
                                os.remove(video_path)
                            elif UPLOAD_ONLY_WITH_PERSON and not data_person_infos:
                                os.remove(video_path)  # đoạn trống, không cần giữ
                            else:
                                dest = os.path.join(PENDING_DIR, os.path.basename(video_path))
                                shutil.move(video_path, dest)
                                print(f"📦 Giữ lại đoạn hỏng để cứu sau: {dest}")
                        except Exception as e:
                            print(f"⚠️ Không dọn được {video_path}: {e}")
                    video_queue.task_done()
            except queue.Empty:
                continue
    except Exception as e:
        import traceback
        print("❌ LỖI trong upload_video")
        traceback.print_exc()

def start_recording(camera_id, connection_string, is_main=False, camera_name=None):
    """Bật MỘT camera. Trả về (status, detail).

    status: "started" | "already_running" | "failed"

    Khác với trước: gọi cho camera thứ hai KHÔNG còn tắt camera thứ nhất nữa. Mỗi
    camera chạy một luồng riêng, có bộ bám vết và cửa sổ hành động riêng, nên ba
    camera cùng nhận diện và cùng lưu kết quả trong một thời điểm.
    """
    global upload_thread
    try:
        if not camera_id or not connection_string:
            msg = "Thiếu thông tin camera: 'camera_id' hoặc 'connection_string'."
            print(f"❌ {msg}")
            return "failed", msg

        camera_id = str(camera_id)
        with _workers_lock:
            cu = _workers.get(camera_id)
            if cu and cu.running:
                # Cùng camera, cùng nguồn -> không làm gì. Đổi nguồn -> dừng rồi mở lại.
                if str(cu.connection_string) == str(connection_string):
                    if cu.is_main != bool(is_main):
                        cu.is_main = bool(is_main)
                    return "already_running", None
                print(f"🔄 Camera {camera_id} đổi nguồn: {cu.connection_string} -> {connection_string}")
                _stop_worker(cu)

            # Thiết bị đã bị camera KHÁC chiếm. Mở nữa chỉ tổ thất bại, mà lại làm
            # hỏng luồng đang chạy tốt.
            for other in _workers.values():
                if other.camera_id != camera_id and str(other.connection_string) == str(connection_string):
                    msg = (f"Nguồn {connection_string} đang được camera {other.camera_name} dùng. "
                           f"Mỗi thiết bị chỉ một camera mở được tại một thời điểm.")
                    print(f"❌ {msg}")
                    return "failed", msg

        connection_value = normalize_source(connection_string)

        # Thiết bị chưa nhận ra thì KHÔNG mở liều.
        #
        # Bảng đo đã có cho tập thiết bị này nhưng thiếu đúng máy này, nghĩa là
        # con số rơi về đánh số thô — và con số thô ấy rất dễ trỏ trúng thiết bị
        # của camera khác, làm hai camera cùng phát một hình. Thà không bật còn hơn
        # bật nhầm máy mà không ai biết.
        if isinstance(connection_value, int) and mac_cameras.device_known(connection_string) is False:
            msg = (
                f"Chưa nhận ra camera số {connection_string} là thiết bị nào — rút ra cắm lại "
                f"camera đó rồi hệ thống sẽ tự đo lại. Xem GET /cameras/devices."
            )
            print(f"❌ {msg}")
            return "failed", msg

        # HAI camera không được cùng trỏ vào MỘT thiết bị.
        #
        # Xảy ra khi sơ đồ số camera đo chưa đủ: máy nào chưa đo được thì rơi về
        # đánh số thô, và con số thô đó có thể trùng đúng vị trí của một máy đã
        # biết. Kết quả là hai camera khác nhau trong danh sách cùng phát một hình,
        # không báo lỗi gì. Chặn ngay và nói rõ nguyên nhân.
        if isinstance(connection_value, int):
            with _workers_lock:
                for other in _workers.values():
                    if other.camera_id == camera_id:
                        continue
                    if normalize_source(other.connection_string) == connection_value:
                        msg = (
                            f"Số {connection_string} và {other.connection_string} đang cùng trỏ vào "
                            f"một thiết bị (vị trí {connection_value}) vì sơ đồ camera chưa đo đủ. "
                            f"Xem GET /cameras/devices, và rút–cắm lại camera chưa nhận được."
                        )
                        print(f"❌ {msg}")
                        return "failed", msg

        # Chặn sớm nếu RTSP không tới được (tránh treo ~30s).
        if isinstance(connection_value, str):
            reachable, reason = probe_tcp(connection_value, timeout=5)
            if not reachable:
                print(f"❌ {reason}")
                return "failed", reason

        try:
            cap = open_capture(connection_value)
        except Exception as e:
            msg = f"Lỗi khởi tạo VideoCapture: {e}"
            print(f"❌ {msg}")
            return "failed", msg

        if not cap.isOpened():
            if isinstance(connection_value, int):
                # Phân biệt hai nguyên nhân hoàn toàn khác nhau. Trước đây lúc nào
                # cũng đổ cho quyền camera, nên rút dây ra là nhận được một câu
                # hướng dẫn cấp quyền — sai hẳn chỗ cần sửa.
                so_thiet_bi = 0
                try:
                    so_thiet_bi = len(mac_cameras.list_devices(force=True))
                except Exception:
                    pass
                if so_thiet_bi and int(connection_string) >= so_thiet_bi:
                    msg = (
                        f"Chưa cắm camera số {connection_string} — máy chỉ thấy {so_thiet_bi} camera. "
                        "Cắm lại là hệ thống tự bật, không cần làm gì thêm."
                    )
                else:
                    msg = (
                        f"Không mở được webcam (số {connection_string}). Thiết bị có thể đang bị "
                        "chương trình khác chiếm. Nếu lỗi còn, chạy ./scripts/setup-camera-permission.sh "
                        "một lần để cấp quyền Camera vĩnh viễn."
                    )
            else:
                msg = f"Không mở được nguồn video: {connection_value}"
            print(f"❌ {msg}")
            cap.release()
            return "failed", msg

        worker = CameraWorker(camera_id, connection_string, is_main=is_main, camera_name=camera_name)
        worker.cap = cap
        worker.running = True
        worker.started_at = time.time()

        with _workers_lock:
            _workers[camera_id] = worker
            with _probe_cache_lock:
                _probe_cache.pop(str(connection_string), None)

        # Một luồng upload duy nhất phục vụ mọi camera: mỗi mục trong hàng đợi đã
        # mang sẵn camera_id. Nhiều luồng upload chỉ làm nghẽn mạng chứ không nhanh hơn.
        if upload_thread is None or not upload_thread.is_alive():
            upload_thread = threading.Thread(target=upload_video, args=(video_queue,), daemon=True)
            upload_thread.start()

        worker.thread = threading.Thread(
            target=record_video, args=(worker, video_queue), daemon=True,
            name=f"camera-{camera_id}",
        )
        worker.thread.start()
        print(f"✅ Đã bật camera {worker.camera_name}" + (" (CHÍNH)" if worker.is_main else ""))
        return "started", None
    except Exception as e:
        import traceback
        print("❌ LỖI trong start_recording")
        traceback.print_exc()
        return "failed", f"Lỗi không mong muốn khi khởi động camera: {e}"


def _stop_worker(worker):
    """Dừng một camera và nhả thiết bị. Gọi khi đang giữ _workers_lock."""
    worker.running = False
    if worker.thread and worker.thread.is_alive():
        worker.thread.join(timeout=5)
    try:
        if worker.cap:
            worker.cap.release()
    except Exception:
        pass
    # Mã bám vết gắn với cảnh vừa quay. Giữ lại sang lần sau thì người mới bước
    # vào lại đội tên người cũ.
    try:
        worker.tracker.reset()
    except Exception:
        pass
    _workers.pop(worker.camera_id, None)
    with _probe_cache_lock:
        _probe_cache.pop(str(worker.connection_string), None)
    for key in (worker.frame_key,) + (("latest_frame",) if worker.is_main else ()):
        try:
            redis_client.delete(key)
        except Exception as e:
            print(f"⚠️ Không xoá được {key}: {e}")
    print(f"🛑 Đã dừng camera {worker.camera_name}")


def stop_recording(camera_id=None, cho_upload=True):
    """Dừng một camera, hoặc tất cả khi không truyền camera_id.

    Giữ nguyên cách gọi cũ `stop_recording()` = dừng hết, vì đó là hành vi mà
    phần tắt máy chủ và các nơi khác đang trông đợi.

    cho_upload=False: không chờ các đoạn video tồn đọng upload xong. Chờ là cần
    khi TẮT MÁY CHỦ (luồng upload chết theo). Còn khi chỉ tạm dừng một camera để
    lấy dữ liệu khuôn mặt thì máy chủ vẫn chạy, luồng upload vẫn làm tiếp — chờ
    chỉ làm hộp thoại treo. Đo ngày 29/9/2026: CAM005 đang gửi lại mấy đoạn bị
    Cloudinary từ chối, lệnh mở camera phải chờ hơn 30 giây, bộ chuyển tiếp của
    Next.js cắt kết nối và admin thấy lỗi 500.
    """
    with _workers_lock:
        if camera_id is None:
            targets = list(_workers.values())
        else:
            w = _workers.get(str(camera_id))
            targets = [w] if w else []

        if not targets:
            print("⚠️ Không có camera nào đang quay.")
            return False

        for w in targets:
            _stop_worker(w)

    if not cho_upload:
        return True

    # Chờ upload nốt đoạn đang dở.
    #
    # Luồng quay vừa đóng đoạn cuối và đẩy vào hàng đợi; nếu thoát ngay thì luồng
    # upload (daemon) bị giết giữa chừng, đoạn đó không bao giờ lên Cloudinary.
    try:
        pending = video_queue.unfinished_tasks
        if pending:
            print(f"⏳ Chờ upload nốt {pending} đoạn trước khi dừng...")
            deadline = time.time() + UPLOAD_DRAIN_SECONDS
            while video_queue.unfinished_tasks and time.time() < deadline:
                time.sleep(0.5)
            if video_queue.unfinished_tasks:
                print(f"⚠️ Vẫn còn {video_queue.unfinished_tasks} đoạn chưa upload "
                      f"sau {UPLOAD_DRAIN_SECONDS}s — file nằm trong {PENDING_DIR}/")
            else:
                print("✅ Đã upload hết đoạn tồn đọng.")
    except Exception as e:
        print(f"⚠️ Lỗi khi chờ upload: {e}")

    return True



DEFAULT_CAMERA_CODE = os.environ.get("DEFAULT_CAMERA_CODE", "CAM001")
AUTOSTART_CAMERA = os.environ.get("AUTOSTART_CAMERA", "true").lower() != "false"


def autostart_default_camera(retries=10, delay=6):
    """Tự bật MỌI camera đang bật sau khi khởi động, chạy trong luồng nền.

    Backend thường chưa sẵn sàng ngay lúc AI Server lên, nên phải thử lại vài lần
    thay vì bỏ cuộc ngay. Chạy nền để không chặn uvicorn khởi động.

    Camera chính được bật TRƯỚC: nó là camera phát tiếng chào và là nguồn của
    trang xem trực tiếp, nên phải lên sớm nhất có thể.
    """
    if not AUTOSTART_CAMERA:
        print("ℹ️  AUTOSTART_CAMERA=false — không tự bật camera.")
        return

    def worker():
        # Đo trước khi mở camera nào: hiệu chỉnh phải chiếm lần lượt từng thiết
        # bị, làm sau khi đã quay thì thiết bị đang bận và kết quả đo sai.
        # Đo có thể hụt vì thiết bị còn đang bận: lúc khởi động lại, tiến trình cũ
        # mất vài giây mới nhả hết camera. Hụt một máy mà vẫn chạy tiếp thì máy đó
        # âm thầm rơi về đánh số thô — tức là mở nhầm camera. Nên thử lại vài lượt.
        # Nhiều nhất hai lượt. Bảng đo hoàn hảo không đáng đổi bằng việc để hệ
        # thống không có camera nào chạy suốt vài phút.
        for lan in range(1, 3):
            try:
                if mac_cameras.is_calibrated():
                    break
                print(f"🔎 Đang đo xem mỗi số camera ứng với thiết bị nào (lượt {lan})...")
                res = mac_cameras.calibrate()
                for r in res.get("chi_tiet", []):
                    print(f"   OpenCV[{r['opencv_index']}] {r['do_phan_giai']:>10} -> {r['thiet_bi']}")
                if res.get("status") == "ok":
                    break
                thieu = res.get("chua_do_duoc") or []
                if thieu:
                    print(f"   chưa đo được (có thể đang bận): {', '.join(thieu)}")
                elif res.get("detail"):
                    print(f"⚠️ Không đo được: {res['detail']}")
                    break
            except Exception as e:
                print(f"⚠️ Lỗi khi đo camera: {e}")
            time.sleep(3)
        else:
            print("⚠️ Vẫn còn camera chưa đo được sơ đồ — xem GET /cameras/devices.")

        for attempt in range(1, retries + 1):
            try:
                res = requests.get(f"{NEXT_PUBLIC_API_BASE_URL}/cameras/dropdown", timeout=10)
                res.raise_for_status()
                cameras = res.json().get("data", [])
            except Exception as e:
                print(f"⚠️ Chưa gọi được Backend để tự bật camera (lần {attempt}): {e}")
                time.sleep(delay)
                continue

            if not cameras:
                print("⚠️ Backend không trả về camera nào.")
                return

            # Camera chính lên trước. Không đánh dấu camera nào là chính thì lấy
            # DEFAULT_CAMERA_CODE để hệ thống cũ vẫn chạy y như trước.
            def la_chinh(c):
                if c.get("is_main") is not None:
                    return bool(c.get("is_main"))
                return str(c.get("camera_display", "")).upper().startswith(DEFAULT_CAMERA_CODE.upper())

            co_chinh = any(la_chinh(c) for c in cameras)
            if not co_chinh:
                print(f"⚠️ Chưa camera nào được đặt làm camera chính, và cũng không "
                      f"thấy {DEFAULT_CAMERA_CODE}. Sẽ không có camera nào phát tiếng chào.")
            thu_tu = sorted(cameras, key=lambda c: (not la_chinh(c), str(c.get("camera_display", ""))))

            bat_duoc = 0
            for cam in thu_tu:
                # Chỉ tự bật nguồn dùng được: file video mẫu và camera đang tắt thì bỏ qua.
                if str(cam.get("status") or "Active").lower() not in ("active", "true", "1"):
                    continue
                status, detail = start_recording(
                    cam["_id"], cam["connection_string"],
                    is_main=la_chinh(cam), camera_name=cam.get("camera_display"),
                )
                if status in ("started", "already_running"):
                    bat_duoc += 1
                    print(f"▶️  {cam['camera_display']}" + (" (CHÍNH)" if la_chinh(cam) else ""))
                else:
                    print(f"⚠️ Không bật được {cam['camera_display']}: {detail or status}")

            if bat_duoc:
                print(f"✅ Đang chạy đồng thời {bat_duoc} camera.")
                _canh_gac()
                return
            print(f"⚠️ Chưa bật được camera nào (lần {attempt}).")
            time.sleep(delay)
        print("❌ Chưa bật được camera nào. Vẫn tiếp tục canh để bật lại khi có thể.")
        _canh_gac()

    threading.Thread(target=worker, daemon=True, name="autostart-camera").start()


# Bao lâu ngó lại một lần xem có camera nào cần bật.
CAMERA_WATCH_INTERVAL = float(os.environ.get("CAMERA_WATCH_INTERVAL", "20"))


def _do_lai_so_do_neu_doi_thiet_bi():
    """Cắm thêm hoặc đổi cổng USB thì ĐO LẠI, không chỉ đo lại cho máy vừa cắm.

    VÌ SAO PHẢI DỪNG HẾT RỒI MỚI ĐO
    Rút hay cắm một camera làm XÊ DỊCH số của OpenCV cho TẤT CẢ các máy còn lại.
    Nghĩa là sau một lần cắm thêm, ngay cả camera đang chạy ngon lành cũng có thể
    đang giữ số không còn đúng nữa. Mà đo thì phải chiếm lần lượt từng thiết bị,
    nên không đo được khi đang có camera quay. Vì vậy: dừng hết → đo → để luồng
    canh gác bật lại. Mất khoảng mươi giây, đổi lấy việc không ai phải khởi động
    lại dịch vụ bằng tay.

    Mã định danh thiết bị mã hoá cả cổng USB, nên cắm lại vào cổng khác cũng làm
    đổi chữ ký và cũng cần đo lại — đúng như trường hợp ngày 18/8/2026.
    """
    if sys.platform != "darwin":
        return False
    try:
        devices = mac_cameras.list_devices(force=True)
        if not devices or mac_cameras.is_calibrated(devices):
            return False
    except Exception:
        return False

    print("🔌 Tập camera đang cắm đã thay đổi — dừng hết để đo lại sơ đồ.")
    with _workers_lock:
        dang_chay = [w.camera_id for w in _workers.values()]
    if dang_chay:
        stop_recording()
        # Thiết bị không nhả ngay khi luồng quay thoát; đo sớm quá là đo hụt.
        time.sleep(3)
    try:
        res = mac_cameras.calibrate()
        for r in res.get("chi_tiet", []):
            print(f"   OpenCV[{r['opencv_index']}] {r['do_phan_giai']:>10} -> {r['thiet_bi']}")
        if res.get("status") == "ok":
            print("✅ Đã đo lại xong. Luồng canh gác sẽ bật lại các camera.")
        else:
            thieu = res.get("chua_do_duoc") or []
            print(f"⚠️ Đo lại chưa đủ: {', '.join(thieu) or res.get('detail') or 'không rõ'}")
    except Exception as e:
        print(f"⚠️ Lỗi khi đo lại sơ đồ camera: {e}")
    return True


def _canh_gac():
    """Canh những camera ĐANG BẬT trong cấu hình mà chưa chạy, rồi bật lên.

    VÌ SAO CẦN
    Vòng nối lại trong record_video chỉ cứu được camera ĐÃ TỪNG chạy rồi mất kết
    nối. Camera bị rút dây từ trước lúc máy chủ khởi động thì không có luồng nào
    của nó cả — cắm lại vẫn im lìm cho tới khi có người khởi động lại máy chủ.
    Đúng trường hợp vừa gặp: rút CAM003 ra, khởi động lại, cắm vào, không lên.

    Camera hỏng cố định (đường dẫn file của máy Windows, RTSP không tới được) thì
    giãn dần thời gian thử để khỏi tốn công vô ích — mỗi lần thử RTSP hụt là 5 giây
    chờ hết hạn.
    """
    that_bai = {}      # camera_id -> [số lần hụt, thời điểm được thử lại]

    def vong():
        while True:
            # Chờ tới vòng kế tiếp, hoặc tới khi có thiết bị vừa được nhả.
            _danh_thuc_canh_gac.wait(CAMERA_WATCH_INTERVAL)
            _danh_thuc_canh_gac.clear()
            try:
                res = requests.get(f"{NEXT_PUBLIC_API_BASE_URL}/cameras/dropdown", timeout=10)
                res.raise_for_status()
                cameras = res.json().get("data", [])
            except Exception:
                continue

            # Đo lại TRƯỚC khi thử bật: bật bằng bảng đo cũ sẽ mở nhầm thiết bị.
            try:
                if _do_lai_so_do_neu_doi_thiet_bi():
                    that_bai.clear()   # bảng đo mới thì mọi lần hụt trước đó không còn nghĩa
            except Exception as e:
                print(f"⚠️ Lỗi khi kiểm tra thay đổi thiết bị: {e}")

            for cam in cameras:
                cid = str(cam["_id"])
                if str(cam.get("status") or "Active").lower() not in ("active", "true", "1"):
                    continue
                if dang_bi_giu(cam.get("connection_string")):
                    continue  # hộp thoại lấy dữ liệu khuôn mặt đang dùng — xem _thiet_bi_giu
                with _workers_lock:
                    dang_co = cid in _workers
                if dang_co:
                    that_bai.pop(cid, None)
                    continue

                lan, thu_luc = that_bai.get(cid, [0, 0.0])
                if time.time() < thu_luc:
                    continue

                status, detail = start_recording(
                    cid, cam["connection_string"],
                    is_main=bool(cam.get("is_main")), camera_name=cam.get("camera_display"),
                )
                if status in ("started", "already_running"):
                    that_bai.pop(cid, None)
                    print(f"🔁 Đã tự bật lại {cam['camera_display']}.")
                else:
                    lan += 1
                    # Giãn dần: 20s, 40s, 80s… tối đa 5 phút.
                    cho = min(CAMERA_WATCH_INTERVAL * (2 ** min(lan, 4)), 300)
                    that_bai[cid] = [lan, time.time() + cho]
                    if lan <= 2:
                        print(f"⚠️ Chưa bật lại được {cam['camera_display']}: {detail or status}")

    threading.Thread(target=vong, daemon=True, name="camera-watchdog").start()


def probe_cameras(cameras, max_workers=8, probe=True):
    """Kiểm tra song song xem từng camera có mở được không.

    `cameras`: danh sách {"camera_id", "connection_string"}.
    Trả về {camera_id: {"online": bool, "message": str, "reason": str}}.

    Camera đang được quay được báo online ngay mà KHÔNG mở lại thiết bị — mở lần
    hai luôn thất bại vì thiết bị đang bị chiếm, sẽ hiện đỏ nhầm.
    """
    results = {}
    to_probe = []
    now = time.time()
    with _workers_lock:
        active_conns = {str(w.connection_string) for w in _workers.values() if w.state == RUNNING}

    for cam in cameras or []:
        cid = cam.get("camera_id")
        conn = cam.get("connection_string")
        if not cid or conn in (None, ""):
            results[cid] = {"online": False, "message": "Thiếu chuỗi kết nối", "reason": "no_connection"}
            continue

        if str(conn) in active_conns:
            results[cid] = {"online": True, "message": "Đang phát", "reason": "streaming"}
            continue

        if dang_bi_giu(conn):
            results[cid] = {"online": True, "message": "Đang dùng để lấy dữ liệu khuôn mặt", "reason": "enroll"}
            continue

        if not probe:
            results[cid] = {"online": False, "message": "Không đang chạy", "reason": "not_running"}
            continue

        with _probe_cache_lock:
            hit = _probe_cache.get(str(conn))
        if hit and now - hit["at"] < PROBE_TTL:
            results[cid] = dict(hit["value"])
            continue

        to_probe.append((cid, conn))

    def one(item):
        cid, conn = item
        try:
            res = check_connection_url(conn)
            value = {
                "online": res.get("status") == "success",
                "message": res.get("message", ""),
                "reason": "probe",
            }
        except Exception as e:
            value = {"online": False, "message": str(e), "reason": "error"}
        with _probe_cache_lock:
            _probe_cache[str(conn)] = {"at": time.time(), "value": value}
        return cid, value

    if to_probe:
        with ThreadPoolExecutor(max_workers=min(max_workers, len(to_probe))) as pool:
            for cid, value in pool.map(one, to_probe):
                results[cid] = value

    return results


def check_connection_url(url):
    try:
        # 1) Fast TCP reachability check → fail in ~5s (not 30s) with a clear reason.
        reachable, reason = probe_tcp(url, timeout=5)
        if not reachable:
            return {"status": "error", "message": reason}

        # 2) Try to actually open the stream and read one frame.
        source = normalize_source(url)
        cap = open_capture(source)
        if not cap.isOpened():
            cap.release()
            if isinstance(source, int):
                return {
                    "status": "error",
                    "message": (
                        f"Không mở được webcam (index {source}). Trên macOS kiểm tra quyền Camera "
                        "cho ứng dụng chạy uvicorn: System Settings > Privacy & Security > Camera."
                    ),
                }
            if str(url).lower().startswith(("rtsp://", "rtsps://", "http://", "https://")):
                return {"status": "error", "message": "Port mở nhưng không mở được luồng RTSP (sai user/pass, sai path, hoặc codec không hỗ trợ)."}
            # Đường dẫn file: nói đúng nguyên nhân thay vì đổ cho RTSP.
            return {"status": "error", "message": f"Không mở được file video: {url}"}

        ret, frame = cap.read()
        cap.release()

        if not ret:
            return {"status": "error", "message": "Mở được kết nối nhưng không đọc được frame (stream trống hoặc codec không hỗ trợ)."}

        return {"status": "success", "message": "Connection successful"}

    except Exception as e:
        return {"status": "error", "message": str(e)}
