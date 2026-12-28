"""Đọc lời hướng dẫn ra loa trong lúc ghi danh.

Dùng lại bộ tổng hợp tiếng của greeting.py (lệnh `say` của macOS, giọng "Linh",
có đệm sẵn thành WAV) thay vì dựng bộ mới — cùng giọng với lời chào hằng ngày thì
người nghe không thấy hai giọng lạ nhau trong cùng một hệ thống.

HAI VIỆC TỆP NÀY LÀM THÊM SO VỚI greeting.py

1. Cờ ĐANG NÓI. Loa và micro của iMac nằm cách nhau vài centimet. Nếu để micro mở
   trong lúc loa đang đọc yêu cầu thì hệ thống nghe thấy chính nó và tự ra lệnh
   cho mình. Bán song công là cách rẻ nhất để tránh: is_speaking() cho phần nghe
   biết khi nào phải câm. Khử vọng thật thì tốn công hơn nhiều mà lợi không đáng.

2. Hàng đợi lời thoại. Máy trạng thái hay phát vài câu liền nhau ("đủ 5 góc rồi",
   "mời anh chị bước ra"). greeting.py có khoá riêng chống chồng tiếng, nhưng nó
   không giữ THỨ TỰ. Ở đây thứ tự là bắt buộc — đọc ngược thì lời hướng dẫn thành
   vô nghĩa.
"""
import os
import queue
import threading
import time

from modules.storage import greeting

LANG = os.environ.get("ENROLL_VOICE_LANG", "vi")

_lock = threading.Lock()
_speaking_until = 0.0
_queue = queue.Queue()
_worker = None
_history = []
_HISTORY_MAX = 40

# Đệm sau khi phát xong: loa còn dư âm và micro còn trong bộ nhớ đệm một khoảnh
# khắc nữa. Mở micro ngay lập tức vẫn bắt được đuôi câu vừa đọc.
TAIL_SECONDS = float(os.environ.get("ENROLL_VOICE_TAIL", "0.35"))


def _run():
    global _speaking_until
    while True:
        text, done = _queue.get()
        if text is None:
            _queue.task_done()
            break
        token = None
        try:
            token = greeting._synthesize(text, LANG)
            if token:
                path = os.path.join(greeting.AUDIO_DIR, token)
                if os.path.exists(path):
                    with _lock:
                        # Đặt mốc TRƯỚC khi phát, cộng thừa ra; mốc thật được
                        # chốt lại ngay sau khi phát xong.
                        _speaking_until = time.monotonic() + 60
                    greeting._play_local(path)
        except Exception as e:
            print(f"⚠️ Không đọc được lời hướng dẫn: {e}")
        finally:
            with _lock:
                _speaking_until = time.monotonic() + TAIL_SECONDS
                _history.append({"text": text, "audio": token, "at": time.time()})
                del _history[:-_HISTORY_MAX]
            if done is not None:
                done.set()
            _queue.task_done()


def _ensure_worker():
    global _worker
    if _worker is None or not _worker.is_alive():
        _worker = threading.Thread(target=_run, daemon=True)
        _worker.start()


def say(text, wait=False, timeout=30):
    """Xếp một câu vào hàng đợi đọc.

    wait=True thì chặn tới khi đọc xong — dùng cho câu hỏi, vì hỏi xong phải mở
    micro ngay; wait=False cho câu thông báo không cần chờ.
    """
    if not text:
        return None
    _ensure_worker()
    done = threading.Event() if wait else None
    _queue.put((text, done))
    if done is not None:
        done.wait(timeout)
    return text


def is_speaking():
    """Loa có đang bận không. Phần nghe phải câm khi hàm này trả về True."""
    with _lock:
        return time.monotonic() < _speaking_until


def wait_until_quiet(timeout=30):
    """Chờ cho loa đọc xong hết hàng đợi."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if _queue.empty() and not is_speaking():
            return True
        time.sleep(0.05)
    return False


def drain():
    """Bỏ những câu chưa kịp đọc. Dùng khi phiên bị huỷ giữa chừng — lúc đó lời
    hướng dẫn cho bước cũ đọc tiếp chỉ làm người nghe rối."""
    try:
        while True:
            _queue.get_nowait()
            _queue.task_done()
    except queue.Empty:
        pass


def recent(limit=10):
    with _lock:
        return list(_history[-limit:])
