"""Giới hạn số nhân CPU mà các thư viện tính toán được phép dùng.

PyTorch (YOLO, LSTM), TensorFlow (FaceNet), OpenCV và NumPy mặc định đều vơ hết
số nhân của máy. Trên iMac 8 nhân, tiến trình AI chiếm tới ~670% CPU, đẩy load
average lên 7,5 và bỏ đói Backend, Next.js dev server lẫn MongoDB — giao diện web
bị khựng mỗi lần chuyển trang.

Luồng xem trực tiếp vốn đã bị chặn ở 10 fps (setTimeout 100 ms trong
camera.controller.ts) nên mô hình chạy nhanh hơn mức đó cũng không ai thấy. Chừa
lại vài nhân cho phần còn lại của hệ thống gần như không mất gì.

Phải đặt các biến môi trường này TRƯỚC khi torch/tensorflow/numpy được nạp — đọc
xong lúc khởi tạo là chúng không xem lại nữa. Đặt ở __init__.py của gói `modules`
để bất cứ đường nhập nào (`modules.storage.main`, `modules.multi_task...`) cũng
chạy qua đây trước.

Chỉnh bằng biến môi trường AI_NUM_THREADS, đặt 0 để trả lại mặc định của thư viện.
"""

import os


def _resolve_threads():
    raw = os.environ.get("AI_NUM_THREADS")
    if raw is not None:
        try:
            return max(0, int(raw))
        except ValueError:
            pass
    total = os.cpu_count() or 4
    # Chừa 4 nhân cho Backend, frontend, MongoDB, Redis và hệ điều hành.
    return max(2, total - 4)


AI_NUM_THREADS = _resolve_threads()

if AI_NUM_THREADS:
    _value = str(AI_NUM_THREADS)
    for _var in (
        "OMP_NUM_THREADS",          # PyTorch, OpenBLAS, MKL đều đọc biến này
        "MKL_NUM_THREADS",
        "OPENBLAS_NUM_THREADS",
        "NUMEXPR_NUM_THREADS",
        "VECLIB_MAXIMUM_THREADS",   # Accelerate của macOS
        "TF_NUM_INTRAOP_THREADS",
        "TF_NUM_INTEROP_THREADS",
    ):
        # setdefault: ai đã đặt sẵn ngoài môi trường thì tôn trọng lựa chọn đó.
        os.environ.setdefault(_var, _value)


# ---------------------------------------------------------------------------
# Thiết bị tính toán
# ---------------------------------------------------------------------------
# Đo trên iMac M3 (máy rảnh), chi tiết trong ghi chú bên dưới mỗi mục:
#
#   YOLO phát hiện mặt+người   CPU 50,1 ms  |  MPS 13,4 ms   -> MPS nhanh hơn 3,7x
#   LSTM nhận diện hành động   CPU 0,60 ms  |  MPS 0,43 ms   -> MPS nhanh hơn 1,4x
#   FaceNet (TensorFlow)       CPU 20,4 ms  |  Metal 69,4 ms -> CPU nhanh hơn 3,4x
#
# Hai khung tính toán đi NGƯỢC chiều nhau nên không thể đặt một lựa chọn chung:
# PyTorch thắng trên GPU, TensorFlow thua. Lý do TensorFlow thua là dữ liệu quá
# nhỏ (1 ảnh 160x160): chi phí chuyển dữ liệu qua GPU và khởi động kernel lớn hơn
# chính phép tích chập.

# MPS chưa hiện thực hết mọi phép toán. Có biến này thì phép nào thiếu sẽ tự lùi
# về CPU thay vì ném lỗi giữa lúc đang chạy.
os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")

# Chặn trần bộ nhớ GPU.
#
# Chip M-series dùng BỘ NHỚ HỢP NHẤT: cái mà PyTorch xin cho GPU chính là RAM của
# máy, không phải một khoang riêng như card rời. Sau khi chuyển YOLO sang MPS,
# tiến trình AI tăng từ ~1,1 GB lên ~2,9 GB vì bộ nhớ đệm của MPS. Trên máy 24 GB
# đang chạy cả MongoDB, backend, Next dev server và VS Code thì đó là phần đáng
# kể, và khi RAM cạn thì macOS giết tiến trình — nhiều khả năng đây là lý do
# backend chết lúc 14/8.
#
# PHẢI đặt CẢ HAI ngưỡng. PyTorch có high (trần cứng) và low (mức bắt đầu giải
# phóng bộ đệm), mặc định 1.7 và 1.4, và nó bắt buộc low <= high. Đặt mỗi high=0.5
# mà để low nguyên 1.4 thì bộ cấp phát MPS ném "invalid low watermark ratio 1.4"
# ngay lúc YOLO gọi .to('mps') -> load_models() chết -> toàn bộ nhận diện ngừng
# hoạt động. Đã xảy ra thật ngày 14/8.
_mps_high = float(os.environ.get("MPS_MEMORY_RATIO", "0.7"))
os.environ.setdefault("PYTORCH_MPS_HIGH_WATERMARK_RATIO", f"{_mps_high:.2f}")
# Tính low từ high nên hai giá trị không bao giờ mâu thuẫn được nữa.
os.environ.setdefault("PYTORCH_MPS_LOW_WATERMARK_RATIO", f"{_mps_high * 0.75:.2f}")

# "auto" (mặc định) tự chọn; đặt "cpu" để quay về hành vi cũ khi cần đối chiếu.
AI_DEVICE = os.environ.get("AI_DEVICE", "auto").lower()

# FaceNet chạy CPU nhanh hơn nên mặc định TẮT Metal cho TensorFlow.
TF_USE_METAL = os.environ.get("TF_USE_METAL", "false").lower() == "true"


def resolve_torch_device():
    """Thiết bị cho PyTorch. Chỉ gọi SAU khi torch đã được nạp.

    Không nhập torch ở đầu tệp: cả mục đích của __init__ này là đặt xong biến môi
    trường TRƯỚC khi bất kỳ thư viện tính toán nào được nạp.
    """
    import torch

    if AI_DEVICE not in ("auto", ""):
        return AI_DEVICE
    if torch.cuda.is_available():
        return "cuda:0"
    mps = getattr(torch.backends, "mps", None)
    if mps is not None and mps.is_available():
        return "mps"
    return "cpu"


# ---------------------------------------------------------------------------
# Khoá nội bộ khi gọi API backend (11/12/2026)
# ---------------------------------------------------------------------------
# API backend đã khoá theo vai trò; mọi tiến trình nhập gói `modules` (máy AI,
# ghi danh, scripts/train_face_model.py…) đều gọi API qua `requests`, nên gắn
# khoá ở đây là phủ hết. Chi tiết trong modules/khoa_noi_bo.py.
# Bọc try: vài môi trường đo đạc (state/venv-kpi) nhập gói này mà không cài
# dotenv/requests, và cũng chẳng gọi API.
try:
    from dotenv import load_dotenv as _load_dotenv

    _load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))
    from .khoa_noi_bo import gan_khoa_noi_bo as _gan_khoa_noi_bo

    _gan_khoa_noi_bo()
except ImportError:
    pass
