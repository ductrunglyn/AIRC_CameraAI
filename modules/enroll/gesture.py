"""Nhận cử chỉ bàn tay để điều khiển luồng ghi danh.

BA CỬ CHỈ, KHÔNG HƠN
    bàn tay mở   -> đánh thức / bắt đầu
    ngón cái lên -> đồng ý
    nắm tay      -> không / huỷ

Ít cử chỉ thì mỗi cử chỉ khác hẳn nhau về hình dạng, nên gần như không nhận nhầm.
Thêm cử chỉ thứ tư na ná là bắt đầu phải đánh đổi độ chính xác.

VÌ SAO KHÔNG DÙNG MÔ HÌNH HÀNH ĐỘNG CÓ SẴN
modules/multi_task/HumanActionRecognition có sáu lớp: nhảy, nhảy dang tay, đấm,
vẫy hai tay, vẫy một tay, vỗ tay. Đó là hành động TOÀN THÂN kéo dài vài giây, đọc
từ chuỗi khung hình. Làm câu lệnh thì vừa chậm vừa dễ kích hoạt nhầm — ai đó vẫy
tay chào nhau trong phòng cũng thành ra một câu lệnh. MediaPipe Hands cho 21 điểm
trên bàn tay, đọc được tư thế ngón chỉ từ MỘT khung hình, dứt khoát hơn nhiều.

VÌ SAO PHẢI "NẠP KHI CẦN"
Đây là yêu cầu rõ ràng: không để mô hình chạy liên tục cùng hệ thống. Tiến trình
AI đã phải giới hạn số luồng vì trước đây nó bỏ đói giao diện web, nên thêm một
mô hình chạy mọi khung hình là quay lại đúng vấn đề cũ.

Ba lớp bảo vệ:
  1. Mô hình chỉ được DỰNG khi arm() được gọi lần đầu, không phải lúc nạp mô-đun.
  2. Chỉ xử lý một trong SKIP khung hình — cử chỉ do người giữ vài giây, không cần
     đọc 25 lần mỗi giây.
  3. Không ai gọi tới trong IDLE_RELEASE giây thì tự giải phóng mô hình.

Nghĩa là ở trạng thái giám sát bình thường, tệp này tốn đúng 0 phép tính.
"""
import os
import threading
import time

OPEN_PALM = "open_palm"
THUMBS_UP = "thumbs_up"
FIST = "fist"

GESTURE_VI = {
    OPEN_PALM: "bàn tay mở",
    THUMBS_UP: "ngón cái giơ lên",
    FIST: "nắm tay",
}

# Xử lý 1 trong bao nhiêu khung hình.
SKIP = int(os.environ.get("ENROLL_GESTURE_SKIP", "4"))
# Không dùng tới bao lâu thì nhả mô hình.
IDLE_RELEASE = float(os.environ.get("ENROLL_GESTURE_IDLE", "45"))
# Phải thấy cùng một cử chỉ bao nhiêu lần liên tiếp mới tính là có ý.
HOLD = int(os.environ.get("ENROLL_GESTURE_HOLD", "3"))

_lock = threading.Lock()
_hands = None
_armed = False
_last_use = 0.0
_frame_no = 0
_streak_name = None
_streak = 0

# Chỉ số đầu ngón và đốt giữa theo quy ước MediaPipe Hands.
_TIPS = {"thumb": 4, "index": 8, "middle": 12, "ring": 16, "pinky": 20}
_PIPS = {"thumb": 2, "index": 6, "middle": 10, "ring": 14, "pinky": 18}


def _build():
    import mediapipe as mp

    return mp.solutions.hands.Hands(
        static_image_mode=False,
        max_num_hands=1,
        # Bậc 0 là bản nhẹ nhất. Ba cử chỉ này khác nhau rõ tới mức không cần bản
        # nặng hơn, mà bản nặng thì tốn gấp mấy lần.
        model_complexity=0,
        min_detection_confidence=0.6,
        min_tracking_confidence=0.5,
    )


def arm():
    """Bật phần nhận cử chỉ. Máy trạng thái gọi khi bước tới chỗ cần chờ tay."""
    global _armed, _last_use
    with _lock:
        _armed = True
        _last_use = time.monotonic()


def disarm():
    """Tắt và nhả mô hình ngay, không đợi hết giờ chờ."""
    global _armed, _hands, _streak_name, _streak
    with _lock:
        _armed = False
        _streak_name, _streak = None, 0
        if _hands is not None:
            try:
                _hands.close()
            except Exception:
                pass
            _hands = None


def is_armed():
    with _lock:
        return _armed


def _release_if_idle():
    global _hands
    if _hands is not None and time.monotonic() - _last_use > IDLE_RELEASE:
        try:
            _hands.close()
        except Exception:
            pass
        _hands = None


def _fingers_up(lm, handed_label):
    """Trả về dict ngón nào đang duỗi.

    Bốn ngón dài: đầu ngón cao hơn đốt giữa (toạ độ y nhỏ hơn) là duỗi. Ngón cái
    nằm ngang nên phải xét theo trục x, và chiều thì ngược nhau giữa tay trái và
    tay phải — chỗ này hay bị bỏ sót khiến "ngón cái giơ lên" chỉ nhận được ở một
    bên tay.
    """
    up = {}
    for name in ("index", "middle", "ring", "pinky"):
        up[name] = lm[_TIPS[name]].y < lm[_PIPS[name]].y
    if handed_label == "Left":
        up["thumb"] = lm[_TIPS["thumb"]].x > lm[_PIPS["thumb"]].x
    else:
        up["thumb"] = lm[_TIPS["thumb"]].x < lm[_PIPS["thumb"]].x
    return up


def _classify(lm, handed_label):
    up = _fingers_up(lm, handed_label)
    long_up = sum(1 for k in ("index", "middle", "ring", "pinky") if up[k])

    if long_up >= 4 and up["thumb"]:
        return OPEN_PALM
    if long_up == 0 and up["thumb"]:
        # Ngón cái phải thực sự chĩa LÊN, không phải chìa ngang khi nắm tay hờ.
        if lm[_TIPS["thumb"]].y < lm[_PIPS["index"]].y:
            return THUMBS_UP
        return FIST
    if long_up == 0:
        return FIST
    return None


def feed(frame):
    """Nạp một khung hình. Trả về tên cử chỉ VỪA được chốt, hoặc None.

    Không bật thì trả None ngay, không chạm vào mô hình.
    """
    global _hands, _frame_no, _last_use, _streak_name, _streak

    with _lock:
        if not _armed:
            _release_if_idle()
            return None
        _frame_no += 1
        if _frame_no % SKIP:
            return None
        if _hands is None:
            try:
                _hands = _build()
            except Exception as e:
                print(f"⚠️ Không dựng được bộ nhận cử chỉ: {e}")
                return None
        hands = _hands
        _last_use = time.monotonic()

    try:
        import cv2

        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        rgb.flags.writeable = False
        result = hands.process(rgb)
    except Exception as e:
        print(f"⚠️ Lỗi khi đọc cử chỉ: {e}")
        return None

    name = None
    if result.multi_hand_landmarks:
        lm = result.multi_hand_landmarks[0].landmark
        label = "Right"
        if result.multi_handedness:
            try:
                label = result.multi_handedness[0].classification[0].label
            except Exception:
                pass
        name = _classify(lm, label)

    with _lock:
        if name is not None and name == _streak_name:
            _streak += 1
        else:
            _streak_name, _streak = name, 1 if name else 0
        if name is not None and _streak == HOLD:
            return name
    return None


def stats():
    with _lock:
        return {
            "armed": _armed,
            "model_loaded": _hands is not None,
            "skip": SKIP,
            "hold": HOLD,
            "idle_release": IDLE_RELEASE,
            "current": _streak_name,
        }
