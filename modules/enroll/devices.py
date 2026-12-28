"""Camera nào nói được, camera nào nghe được.

VÌ SAO CẦN TẦNG NÀY
Hệ thống có nhiều camera chạy đồng thời, nhưng admin chỉ đứng trước ĐÚNG MỘT
camera tại một thời điểm. Khi nhận ra admin, hệ thống biết ngay admin đang ở
camera nào — và từ đó phải biết luôn: camera đó có loa để đọc yêu cầu không, có
micro để nghe câu trả lời không.

Hôm nay chỉ máy iMac có loa và micro. Camera cắm thẳng vào iMac (webcam tích hợp,
hay webcam USB) dùng chung bộ loa-micro đó. Camera IP thì chưa có gì.

Điểm quan trọng: KHÔNG viết cứng "chỉ CAM001 mới chạy được". Toàn bộ phần còn lại
của luồng ghi danh chỉ hỏi tầng này hai câu — nói được không, nghe được không — và
cư xử theo câu trả lời. Khi anh lắp loa và micro cho camera IP, việc phải làm là
KHAI BÁO THÊM ở đây, không phải sửa máy trạng thái.

CÁCH KHAI BÁO
Mặc định: nguồn là chỉ số thiết bị ("0", "1"…) -> gắn với iMac -> có loa và micro.
Còn lại (rtsp://, http://, đường dẫn file) -> chưa có tiếng.

Ghi đè bằng biến môi trường khi lắp thêm phần cứng:

    ENROLL_AUDIO_MAP="CAM002=local,CAM004=none"

  local : dùng loa và micro của máy chủ
  none  : không có tiếng
"""
import os

LOCAL = "local"
NONE = "none"


def _parse_map(raw):
    out = {}
    for part in (raw or "").split(","):
        part = part.strip()
        if not part or "=" not in part:
            continue
        code, kind = part.split("=", 1)
        code, kind = code.strip().upper(), kind.strip().lower()
        if code and kind in (LOCAL, NONE):
            out[code] = kind
    return out


_OVERRIDES = _parse_map(os.environ.get("ENROLL_AUDIO_MAP", ""))


def _is_local_source(connection_string):
    """Nguồn có phải thiết bị cắm thẳng vào máy chủ không.

    Cùng quy ước với normalize_source() bên modules/storage/main.py: chuỗi toàn
    chữ số là chỉ số webcam của chính máy này.
    """
    return str(connection_string or "").strip().isdigit()


class AudioEndpoint:
    """Khả năng âm thanh của một camera.

    Cố ý KHÔNG tự phát tiếng ở đây. Việc phát nằm ở enroll/voice.py, chỗ này chỉ
    trả lời "có làm được không" — nhờ vậy máy trạng thái kiểm tra được điều kiện
    trước khi bắt đầu, thay vì chạy nửa chừng mới phát hiện không có loa.
    """

    def __init__(self, camera_code, kind):
        self.camera_code = (camera_code or "").upper()
        self.kind = kind

    @property
    def can_speak(self):
        return self.kind == LOCAL

    @property
    def can_listen(self):
        return self.kind == LOCAL

    def describe(self):
        if self.kind == LOCAL:
            return "dùng loa và micro của máy chủ"
        return "camera này chưa có loa và micro"

    def as_dict(self):
        return {
            "camera_code": self.camera_code,
            "kind": self.kind,
            "can_speak": self.can_speak,
            "can_listen": self.can_listen,
            "note": self.describe(),
        }


def audio_for(camera_code, connection_string=None):
    """Tra khả năng âm thanh của một camera.

    Khai báo tay trong ENROLL_AUDIO_MAP luôn thắng, để lúc lắp thêm phần cứng chỉ
    cần sửa cấu hình chứ không phải đụng vào mã.
    """
    code = (camera_code or "").upper()
    kind = _OVERRIDES.get(code)
    if kind is None:
        kind = LOCAL if _is_local_source(connection_string) else NONE
    return AudioEndpoint(code, kind)


# ==========================  Vùng loa  ==========================
#
# "Vùng loa" là một BỘ loa-micro dùng chung. Camera nào cùng vùng thì lời chào gộp
# lại phát một lượt; camera khác vùng thì chào độc lập, vì tiếng phát ở hai chỗ
# khác nhau nên không thể chồng lên nhau.
#
#   local        -> loa của chính máy chủ. Mọi camera cắm thẳng vào iMac (webcam
#                   tích hợp và webcam USB) đều chung vùng này vì chỉ có một bộ loa.
#   cam:<MÃ>     -> bộ loa riêng gắn kèm camera đó, thường là camera IP/RTSP.
#
# Camera IP hôm nay chưa có loa: vẫn được xếp vùng riêng và vẫn dựng câu chào để
# trang web phát được, chỉ là chưa đọc ra loa nào ở hiện trường. Lắp loa xong thì
# khai báo, không phải sửa mã:
#
#     CAMERA_SPEAKER_MAP="CAM002=own,CAM007=local"
#
#   own   : camera có bộ loa riêng, đã lắp và dùng được
#   local : dùng chung loa máy chủ (camera đặt ngay cạnh máy chủ)

LOCAL_GROUP = "local"


def _parse_speaker_map(raw):
    out = {}
    for part in (raw or "").split(","):
        part = part.strip()
        if not part or "=" not in part:
            continue
        code, kind = part.split("=", 1)
        code, kind = code.strip().upper(), kind.strip().lower()
        if code and kind in ("own", "local"):
            out[code] = kind
    return out


_SPEAKER_OVERRIDES = _parse_speaker_map(os.environ.get("CAMERA_SPEAKER_MAP", ""))


def speaker_group(camera_code, connection_string=None):
    """Vùng loa của một camera.

    Trả về (mã vùng, phát được thành tiếng ngay bây giờ hay chưa).
    """
    code = (camera_code or "").upper()
    override = _SPEAKER_OVERRIDES.get(code)
    if override == "local":
        return LOCAL_GROUP, True
    if override == "own":
        return f"cam:{code}", True

    # Không khai gì: cắm thẳng vào máy chủ thì dùng loa máy chủ, còn lại là vùng
    # riêng nhưng chưa có phần cứng.
    if _is_local_source(connection_string):
        return LOCAL_GROUP, True
    return f"cam:{code or 'unknown'}", False


def missing_hardware(endpoint):
    """Câu giải thích cho người dùng khi camera chưa đủ điều kiện chạy luồng thoại.

    Trả về None nếu đủ điều kiện.
    """
    if endpoint.can_speak and endpoint.can_listen:
        return None
    return (
        f"Camera {endpoint.camera_code} chưa có loa và micro nên không chạy được "
        f"luồng ghi danh bằng giọng nói. Hãy dùng camera cắm trực tiếp vào máy chủ, "
        f"hoặc lắp loa và micro cho camera này rồi khai báo "
        f"ENROLL_AUDIO_MAP=\"{endpoint.camera_code}=local\"."
    )
