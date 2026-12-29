"""Chào bằng giọng nói khi nhận ra người đã có trong cơ sở dữ liệu.

Luồng hoạt động:

    detect_multi_task (luồng quay)  ->  notify(person_infos)   [rất nhẹ, không chặn]
                                            |
                                        hàng đợi
                                            v
                                     luồng nền _worker()
                                            |
                    tra CSDL -> dựng câu chào -> tổng hợp giọng nói -> phát
                                            |
                                     ghi vào lịch sử để trang web lấy về

Nguyên tắc quan trọng: luồng đọc khung hình KHÔNG ĐƯỢC chờ bất cứ thứ gì ở đây.
Gọi API, chạy `say`, phát loa đều nằm trong luồng nền; `notify()` chỉ đếm và đẩy
vào hàng đợi có giới hạn, đầy thì bỏ qua.

Âm thanh được tổng hợp bằng lệnh `say` sẵn có của macOS (giọng tiếng Việt "Linh"),
ghi ra WAV và lưu lại theo mã băm của câu chào. Cùng một câu chỉ tổng hợp một lần.
File WAV vừa được phát trên loa máy chạy camera, vừa cho trình duyệt tải về qua
`/greetings/audio/<mã>.wav` để người xem từ xa cũng nghe được.
"""

import hashlib
import json
import math
import os
import queue
import random
import re
import subprocess
import sys
import threading
import time
import unicodedata
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime

import requests

from ..enroll import devices
from . import greeting_phrases as phrases

# ==========================  Cấu hình  ==========================

# Chào lại cùng một người sớm nhất sau bao nhiêu giây (mặc định 3 phút).
COOLDOWN = float(os.environ.get("GREETING_COOLDOWN", "180"))

# Người lạ (không nhận ra, hoặc nhận ra nhưng chưa có trong CSDL) chỉ chào chung.
COOLDOWN_UNKNOWN = float(os.environ.get("GREETING_COOLDOWN_UNKNOWN", "120"))

# Giới hạn cho giá trị người dùng đặt từ giao diện.
#
# Chặn dưới 5 giây: đặt 0 thì mỗi khung hình nhận ra ai đó là chào lại người đó,
# loa nói liên tục không dứt và không ai tắt được ngoài việc vào sửa cấu hình.
# Chặn trên 2 giờ: cao hơn nữa thì thực chất là tắt hẳn, mà tắt thì đã có công tắc
# riêng — để một con số khổng lồ ở đây chỉ khiến người sau tưởng hệ thống hỏng.
COOLDOWN_MIN = 5.0
COOLDOWN_MAX = 7200.0

# Người dùng chỉnh từ giao diện thì phải còn nguyên sau khi khởi động lại.
#
# Máy chủ AI chạy dưới launchd và tự nạp lại khi camera hỏng, nên "chỉ giữ trong bộ
# nhớ" nghĩa là con số vừa đặt âm thầm quay về 3 phút vào một lúc nào đó không ai
# ngờ — và triệu chứng ("tự nhiên chào nhiều hơn") thì chẳng chỉ về phía nào cả.
_SETTINGS_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    ".tunnel", "greeting-settings.json",
)


def _load_settings():
    global COOLDOWN, COOLDOWN_UNKNOWN
    try:
        with open(_SETTINGS_PATH, encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        return
    try:
        if data.get("cooldown") is not None:
            COOLDOWN = _kep(float(data["cooldown"]))
        if data.get("cooldown_unknown") is not None:
            COOLDOWN_UNKNOWN = _kep(float(data["cooldown_unknown"]))
    except (TypeError, ValueError):
        pass


def _kep(giay):
    return max(COOLDOWN_MIN, min(COOLDOWN_MAX, float(giay)))


def get_settings():
    return {
        "cooldown": COOLDOWN,
        "cooldown_unknown": COOLDOWN_UNKNOWN,
        "min": COOLDOWN_MIN,
        "max": COOLDOWN_MAX,
        "default": 180.0,
    }


def update_settings(cooldown=None, cooldown_unknown=None):
    """Đổi thời gian chào lại ngay lúc đang chạy, rồi ghi xuống đĩa.

    KHÔNG xoá _last_greeted. Hạ thời gian chờ xuống là những người vừa được chào
    lập tức đủ điều kiện chào lại — đó đúng là ý người dùng. Còn xoá lịch sử thì
    cả phòng bị chào lại một loạt ngay khi vừa bấm Lưu, nghe như hệ thống hỏng.
    """
    global COOLDOWN, COOLDOWN_UNKNOWN
    if cooldown is not None:
        COOLDOWN = _kep(cooldown)
    if cooldown_unknown is not None:
        COOLDOWN_UNKNOWN = _kep(cooldown_unknown)
    try:
        os.makedirs(os.path.dirname(_SETTINGS_PATH), exist_ok=True)
        with open(_SETTINGS_PATH, "w", encoding="utf-8") as f:
            json.dump({"cooldown": COOLDOWN, "cooldown_unknown": COOLDOWN_UNKNOWN},
                      f, ensure_ascii=False, indent=2)
    except Exception as e:
        print(f"⚠️ Không ghi được cài đặt chào: {e}")
    return get_settings()


# Nạp ngay lúc nhập mô-đun, TRƯỚC khi có camera nào chạy — nếu nạp muộn hơn thì
# vài câu chào đầu tiên sau khi khởi động lại vẫn dùng giá trị mặc định.
_load_settings()

# Vừa chào đích danh ai đó xong thì đừng chào chung ngay sau đó — thường là cùng
# một người, khung hình sau tụt độ tin cậy xuống dưới ngưỡng.
UNKNOWN_SUPPRESS_AFTER_KNOWN = float(os.environ.get("GREETING_UNKNOWN_SUPPRESS", "15"))

# Khoảng lặng tối thiểu giữa hai câu chào BẤT KỲ.
MIN_GAP_BETWEEN_GREETINGS = float(os.environ.get("GREETING_MIN_GAP", "2.0"))

# ---- Gom nhiều người vào MỘT câu chào ----
#
# VÌ SAO PHẢI GOM
# Ba camera cùng nhận ra ba người khác nhau trong cùng một khoảnh khắc thì cách cũ
# sinh ba câu chào nối đuôi nhau — nghe như một tràng, và người thứ tư trở đi bị
# hàng đợi vứt đi lặng lẽ. Gom lại thành "Chào buổi sáng anh Trung, anh Tú và chị
# Lan" vừa gọn, vừa không bỏ sót ai.
#
# Cách gom: người đầu tiên được chốt danh tính KHÔNG chào ngay mà mở một cửa sổ
# chờ. Ai được chốt trong cửa sổ đó thì vào chung một câu. Mỗi người mới tới lại
# nới cửa sổ thêm một nhịp, nhưng không bao giờ quá GREETING_BATCH_MAX — nếu không
# một dòng người đi vào liên tục sẽ đẩy lời chào lùi mãi.
BATCH_WINDOW = float(os.environ.get("GREETING_BATCH_WINDOW", "0.6"))
BATCH_MAX_WAIT = float(os.environ.get("GREETING_BATCH_MAX", "1.5"))

# Đọc tối đa bao nhiêu tên trong một câu. Vượt quá thì đọc "và N người nữa" —
# KHÔNG bỏ ai đi im lặng, và lịch sử vẫn ghi đủ tên.
MAX_NAMES_SPOKEN = int(os.environ.get("GREETING_MAX_NAMES", "6"))

# Camera nào được góp người vào lời chào: "all" (mọi camera) hay "main" (chỉ
# camera chính). Để "main" thì người đứng trước camera phụ không bao giờ được chào.
GREETING_SOURCE = os.environ.get("GREETING_SOURCE", "all").strip().lower()

# Hàng đợi giữ tối đa chừng này NGƯỜI đang chờ được chào (không phải số câu — cả
# nhóm gộp thành một câu). Rộng hơn hẳn cỡ một nhóm bình thường, vì bỏ rơi người
# có trong CSDL là điều phải tránh; vượt quá thì mới bỏ, và có ghi log.
MAX_PENDING = int(os.environ.get("GREETING_MAX_PENDING", "16"))

# Phát ra loa của chính máy đang chạy camera. Đây là kịch bản triển lãm: người
# được chào đang đứng trước máy. Đặt "false" nếu chỉ muốn nghe trên trình duyệt.
SPEAK_LOCAL = os.environ.get("GREETING_SPEAK_LOCAL", "true").lower() != "false"

# Giọng đọc của macOS. `say -v '?'` để xem danh sách.
# "Linh" là giọng tiếng Việt, "Samantha" là giọng tiếng Anh tự nhiên nhất có sẵn.
LANGS = ("vi", "en")
VOICES = {
    "vi": os.environ.get("GREETING_VOICE_VI", os.environ.get("GREETING_VOICE", "Linh")),
    "en": os.environ.get("GREETING_VOICE_EN", "Samantha"),
}

# Ngôn ngữ phát ra LOA CỦA MÁY ĐẶT CAMERA (chỗ này không có trình duyệt nào để hỏi).
# Mặc định tiếng Anh cho tất cả mọi người; ai muốn nghe tiếng Việt thì khai
# "lang": "vi" trong greeting_names.json.
# Trình duyệt thì vẫn tự chọn theo ngôn ngữ đang đặt của trang web.
LANG_DEFAULT = os.environ.get("GREETING_LANG", "en").lower()
if LANG_DEFAULT not in LANGS:
    LANG_DEFAULT = "en"

# Tốc độ đọc, đơn vị từ/phút. 175 là mặc định của `say`, nghe tự nhiên nhất.
#
# Từng đặt 210 (= đúng 1,5 lần tốc độ thường, đo trên cả hai giọng: Linh
# 4,59s -> 3,08s; Samantha 3,69s -> 2,48s) nhưng nghe quá gấp gáp nên trả về mức
# thường. Quan hệ giữa -r và tốc độ thật KHÔNG tuyến tính — muốn đổi thì đo lại
# bằng cách so thời lượng file, đừng suy ra bằng phép nhân.
SPEECH_RATE = os.environ.get("GREETING_RATE", "175")

# Câu chào giờ ghép từ nhiều vế nên ít khi trùng nguyên câu; bộ đệm rộng để câu hay
# gặp vẫn dùng lại được (mỗi tệp khoảng 170 KB, đầy là chừng 170 MB).
AUDIO_DIR = os.environ.get("GREETING_AUDIO_DIR", "greetings")
MAX_CACHED_FILES = int(os.environ.get("GREETING_AUDIO_CACHE", "1000"))

# Địa chỉ Backend để tra cứu danh sách người trong CSDL.
API_BASE_URL = os.getenv("NEXT_PUBLIC_API_BASE_URL")
DIRECTORY_TTL = float(os.environ.get("GREETING_DIRECTORY_TTL", "300"))

NAMES_FILE = os.path.join(os.path.dirname(__file__), "greeting_names.json")

MAX_HISTORY = 50


# ==========================  Câu chữ  ==========================

# Bốn khung giờ dùng chung cho cả hai thứ tiếng, chỉ khác lời đọc.
# Tiếng Anh không có "chào buổi trưa" nên khung trưa gộp vào "Good afternoon".
def _period(now=None):
    hour = (now or datetime.now()).hour
    if 5 <= hour < 11:
        return "morning"
    if 11 <= hour < 13:
        return "noon"
    if 13 <= hour < 18:
        return "afternoon"
    return "evening"


GREET_PHRASE = {
    "vi": {
        "morning": "Chào buổi sáng",
        "noon": "Chào buổi trưa",
        "afternoon": "Chào buổi chiều",
        "evening": "Chào buổi tối",
    },
    "en": {
        "morning": "Good morning",
        "noon": "Good afternoon",
        "afternoon": "Good afternoon",
        "evening": "Good evening",
    },
}

# Câu chữ nằm ở greeting_phrases.py: mỗi câu = mở đầu + vế sau, chọn độc lập.

# Từ nối cuối danh sách, và câu đuôi khi quá nhiều người.
LIST_JOIN = {"vi": " và ", "en": " and "}
LIST_MORE = {"vi": "và {n} người nữa", "en": "and {n} others"}


# Xưng hô suy ra từ chức vụ + giới tính. Khoá là position_name viết thường.
# AIRC là phòng nghiên cứu trong trường nên Director/Leader mặc định là thầy/cô.
#
# Tiếng Anh chỉ dùng Mr./Ms. theo giới tính, không phân biệt chức vụ: "Teacher Son"
# không phải tiếng Anh, còn Dr./Prof. thì không suy ra được từ chức vụ trong CSDL.
# Dấu cách nằm sẵn trong giá trị để chỗ trống không đẻ ra hai dấu cách liền nhau.
HONORIFIC_BY_POSITION = {
    "vi": {
        "director": {"male": "thầy", "female": "cô", "other": "quý vị"},
        "leader": {"male": "thầy", "female": "cô", "other": "quý vị"},
        "staff": {"male": "anh", "female": "chị", "other": "bạn"},
        "intern": {"male": "bạn", "female": "bạn", "other": "bạn"},
    },
    "en": {},
}
DEFAULT_HONORIFIC = {
    "vi": {"male": "anh", "female": "chị", "other": "bạn"},
    "en": {"male": "Mr. ", "female": "Ms. ", "other": ""},
}

# Chỉ tiếng Việt mới có bộ mở đầu trang trọng riêng.
FORMAL_HONORIFICS = {"thầy", "cô", "quý vị", "bác", "chú"}


# ==========================  Tiện ích  ==========================

def _norm(name):
    """Chuẩn hoá tên để so khớp: bỏ dấu, bỏ khoảng trắng thừa, viết thường."""
    if not name:
        return ""
    text = unicodedata.normalize("NFD", str(name))
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = text.replace("đ", "d").replace("Đ", "D")
    return re.sub(r"\s+", " ", text).strip().lower()


def _is_anonymous(name):
    """Tên do mô hình trả về khi KHÔNG nhận ra ai."""
    n = _norm(name)
    return (not n) or n == "unknown" or n.startswith("guest")


def la_nguoi_cu(name):
    """"Nguoi Cu 3" — hồ sơ tạo từ trang Duyệt người lạ, chưa có tên thật."""
    return bool(re.fullmatch(r"nguoi cu \d+", _norm(name)))


def _capitalize_first(text):
    return text[:1].upper() + text[1:] if text else text


# ==========================  Trạng thái  ==========================

# Mỗi VÙNG LOA có hàng đợi và luồng đọc riêng.
#
# VÌ SAO KHÔNG DÙNG CHUNG MỘT HÀNG ĐỢI
# Gom lời chào chỉ có nghĩa với những camera cùng chia nhau MỘT bộ loa: ba webcam
# cắm vào iMac thì phải gộp, vì nếu không thì ba câu nối đuôi nhau ở cùng một chỗ.
# Còn camera IP có loa riêng đặt ở phòng khác thì gộp lại là sai — tiếng phát ở hai
# nơi khác nhau, không thể chồng lên nhau, mà gộp thì người ở phòng này lại nghe
# đọc tên người ở phòng kia. Vùng nào chào vùng nấy, độc lập và song song.
#
# Xem modules/enroll/devices.py: speaker_group() quyết định camera thuộc vùng nào.
_groups = {}
_groups_lock = threading.Lock()
_worker_lock = threading.Lock()

# Chỉ một câu được phát ra loa tại một thời điểm. Luồng nền vốn đã tuần tự, nhưng
# speak_now() (nút "Thử chào" trên giao diện) chạy ở luồng riêng — không có khoá
# này thì bấm thử đúng lúc đang chào ai đó là hai giọng chồng lên nhau.
_speak_lock = threading.Lock()

_state_lock = threading.Lock()
_seen_tracks = {}           # mã bám theo -> thời điểm đã xử lý, để không chào lại
# Khoá gồm cả vùng loa: "local|nguyen van trung". Cùng một người xuất hiện ở hai
# vùng khác nhau là hai lần chào ở hai chỗ khác nhau, không phải một.
_last_greeted = {}
_last_spoken_at = 0.0       # thời điểm KẾT THÚC câu chào gần nhất ở loa máy chủ

_history = []               # các sự kiện chào gần đây, cũ -> mới
_history_lock = threading.Lock()
_event_seq = 0

_directory = {}             # tên đã chuẩn hoá -> {full_name, gender, position}
_directory_at = 0.0
_directory_lock = threading.Lock()

_name_overrides = {}
_name_overrides_mtime = None


# ==========================  Danh bạ & tên hiển thị  ==========================

def _load_name_overrides(force=False):
    """Đọc greeting_names.json, tự nạp lại khi file thay đổi."""
    global _name_overrides, _name_overrides_mtime
    try:
        mtime = os.path.getmtime(NAMES_FILE)
    except OSError:
        return _name_overrides
    if not force and mtime == _name_overrides_mtime:
        return _name_overrides
    try:
        with open(NAMES_FILE, "r", encoding="utf-8") as f:
            raw = json.load(f)
    except Exception as e:
        print(f"⚠️ Không đọc được {NAMES_FILE}: {e}")
        return _name_overrides

    table = {}
    for key, value in raw.items():
        if key.startswith("_"):
            continue
        if isinstance(value, str):
            table[_norm(key)] = {"display": value}
        elif isinstance(value, dict):
            table[_norm(key)] = {
                "display": value.get("display"),
                "honorific": value.get("honorific"),
                "lang": value.get("lang"),
            }
    _name_overrides = table
    _name_overrides_mtime = mtime
    return _name_overrides


def _fetch_directory(force=False):
    """Danh sách người trong CSDL, có bộ đệm. CHỈ gọi từ luồng nền."""
    global _directory, _directory_at
    now = time.monotonic()
    with _directory_lock:
        fresh = _directory and (now - _directory_at) < DIRECTORY_TTL
        if fresh and not force:
            return _directory

    table = {}
    try:
        res = requests.get(f"{API_BASE_URL}/people", params={"limit": 1000}, timeout=8)
        res.raise_for_status()
        for person in res.json().get("data", []):
            full_name = person.get("full_name")
            if not full_name:
                continue
            # position_display có dạng "CODE - Tên chức vụ"
            display = person.get("position_display") or ""
            position = display.split(" - ", 1)[1] if " - " in display else display
            table[_norm(full_name)] = {
                "full_name": full_name,
                "person_code": person.get("person_code"),
                "gender": (person.get("gender") or "").lower(),
                "position": position.strip(),
            }
    except Exception as e:
        print(f"⚠️ Không lấy được danh sách người từ Backend: {e}")
        # Giữ nguyên bản đệm cũ còn hơn coi mọi người là người lạ.
        with _directory_lock:
            return _directory

    with _directory_lock:
        _directory = table
        _directory_at = time.monotonic()
        return _directory


# Nạp lại danh bạ vì thiếu tên tối đa một lần mỗi chừng này giây — một người đã bị
# xoá khỏi CSDL mà kho chưa dựng lại thì lần nào tra cũng thiếu, không được để mỗi
# lời chào kéo theo một lượt gọi Backend.
DIRECTORY_MISS_REFRESH = float(os.environ.get("GREETING_DIRECTORY_MISS_REFRESH", "10"))
_nap_lai_luc = -1e9


def _nap_lai_danh_ba_khi_thieu(directory):
    """Nạp lại danh bạ ngay (có giới hạn tần suất) khi tra thiếu một tên."""
    global _nap_lai_luc
    now = time.monotonic()
    with _directory_lock:
        if now - _nap_lai_luc < DIRECTORY_MISS_REFRESH:
            return directory
        _nap_lai_luc = now
    return _fetch_directory(force=True)


def _honorific(person, lang):
    """Chọn cách xưng hô.

    Tiếng Việt: theo "honorific" trong file cấu hình, rồi tới chức vụ + giới tính.
    Tiếng Anh: luôn là Mr./Ms. theo giới tính, không có ngoại lệ.
    """
    if lang == "vi":
        override = _load_name_overrides().get(_norm(person["full_name"]), {})
        if override.get("honorific"):
            return override["honorific"]

    default = DEFAULT_HONORIFIC[lang]
    table = HONORIFIC_BY_POSITION[lang].get((person.get("position") or "").lower(), default)
    return table.get(person.get("gender") or "other", table.get("other", ""))


def _display_name(full_name, lang="vi"):
    """Tên đem đi đọc.

    Tiếng Việt dùng bản có dấu trong greeting_names.json, không có thì đọc nguyên
    tên trong CSDL. Tiếng Anh luôn dùng tên KHÔNG dấu — giọng Samantha gặp chữ có
    dấu tiếng Việt sẽ đọc sai bét.
    """
    if lang != "vi":
        return full_name
    override = _load_name_overrides().get(_norm(full_name), {})
    return override.get("display") or full_name


def person_lang(person):
    """Ngôn ngữ bị ép cho riêng người này, hoặc None nếu để hệ thống tự quyết.

    Khai bằng "lang" trong greeting_names.json. Mặc định mọi người được chào bằng
    tiếng Anh, nên trường này chủ yếu dùng để khai "vi" cho ai muốn nghe tiếng Việt
    — họ sẽ nghe tiếng Việt ở mọi nơi, kể cả khi trang web đang để tiếng Anh.
    """
    if not person:
        return None
    override = _load_name_overrides().get(_norm(person["full_name"]), {})
    lang = (override.get("lang") or "").lower()
    return lang if lang in LANGS else None


# ==========================  Dựng câu chào  ==========================

# ---- Chọn câu sao cho không lặp ----
#
# Bốc ngẫu nhiên thuần tuý vẫn lặp nhiều hơn người ta tưởng, và chỉ nhớ "lần trước
# của riêng người này" thì không đủ: người đứng cạnh loa nghe câu chào của MỌI người.
# Nên nhớ hai lớp: câu nào vừa phát ở loa (cho mọi người) và câu nào người này vừa
# nghe. Luôn chọn trong nửa ít dùng gần đây nhất — vừa xoay hết kho câu, vừa không
# thành một vòng cố định đoán trước được.
_chon_lock = threading.Lock()
_luot_chon = 0
_dung_luc = {}              # (ngôn ngữ, câu) -> lượt dùng gần nhất
_nguoi_da_nghe = {}         # khoá người nghe -> các câu nghe gần đây

NHO_MOI_NGUOI = 6           # 6 vế = khoảng 3 lời chào gần nhất của người đó


def _chon(options, lang, ai):
    global _luot_chon
    options = list(dict.fromkeys(options))
    with _chon_lock:
        nghe = _nguoi_da_nghe.setdefault(f"{ai}:{lang}", deque(maxlen=NHO_MOI_NGUOI))
        con = [o for o in options if o not in nghe] or options
        random.shuffle(con)          # để những câu chưa dùng bao giờ không ra theo thứ tự
        con.sort(key=lambda o: _dung_luc.get((lang, o), 0))
        cau = random.choice(con[: math.ceil(len(con) / 2)])
        _luot_chon += 1
        _dung_luc[(lang, cau)] = _luot_chon
        nghe.append(cau)
        return cau


# ---- Hoàn cảnh gặp ----
#
# Sổ ghi lần cuối chào từng người, để phân biệt "gặp lần đầu hôm nay", "vừa gặp
# xong" và "lâu lắm mới gặp". Phải ghi xuống đĩa: máy chủ AI tự khởi động lại khi
# camera hỏng, quên sạch thì cả phòng lại được chào như mới đến buổi sáng.
_SO_GAP_PATH = os.path.join(os.path.dirname(_SETTINGS_PATH), "greeting-last-seen.json")
LAU_NGAY = int(os.environ.get("GREETING_LONG_ABSENCE_DAYS", "7"))
_so_gap = None              # tên đã chuẩn hoá -> thời điểm (giây) chào lần cuối
_so_gap_lock = threading.Lock()


def _doc_so_gap():
    """Gọi khi ĐANG giữ _so_gap_lock."""
    global _so_gap
    if _so_gap is None:
        try:
            with open(_SO_GAP_PATH, encoding="utf-8") as f:
                _so_gap = {str(k): float(v) for k, v in json.load(f).items()}
        except Exception:
            _so_gap = {}
    return _so_gap


def _ghi_da_gap(people, now=None):
    luc = (now or datetime.now()).timestamp()
    with _so_gap_lock:
        so = _doc_so_gap()
        for p in people:
            so[_norm(p["full_name"])] = luc
        try:
            os.makedirs(os.path.dirname(_SO_GAP_PATH), exist_ok=True)
            tam = _SO_GAP_PATH + ".tmp"
            with open(tam, "w", encoding="utf-8") as f:
                json.dump(so, f, ensure_ascii=False)
            os.replace(tam, _SO_GAP_PATH)
        except Exception as e:
            print(f"⚠️ Không ghi được sổ gặp: {e}")


def _hoan_canh(person, now=None):
    """"dau_ngay" | "gap_lai" | "lau_ngay". Chưa có trong sổ thì coi như đầu ngày —
    không nói "lâu rồi không gặp" với người mà hệ thống chưa từng chào."""
    with _so_gap_lock:
        luc = _doc_so_gap().get(_norm(person["full_name"]))
    if luc is None:
        return "dau_ngay"
    cach = ((now or datetime.now()).date() - datetime.fromtimestamp(luc).date()).days
    if cach <= 0:
        return "gap_lai"
    return "lau_ngay" if cach >= LAU_NGAY else "dau_ngay"


def _dip_dac_biet(ngay, person=None):
    """(kho câu theo ngôn ngữ, có luôn dùng không) của dịp hôm nay, hoặc None."""
    mung_mot = phrases.TET.get(ngay.year)
    if mung_mot:
        lech = (ngay - date(ngay.year, *mung_mot)).days
        if -phrases.TET_TRUOC <= lech < 0:
            return phrases.OCCASION_TET["truoc"], False
        if 0 <= lech <= phrases.TET_SAU:
            return phrases.OCCASION_TET["sau"], lech <= 2
    for dip in phrases.OCCASIONS:
        if not dip["tu"] <= (ngay.month, ngay.day) <= dip["den"]:
            continue
        if dip["ai"] == "nu" and (person or {}).get("gender") != "female":
            continue
        if dip["ai"] == "thay_co" and not (person and _honorific(person, "vi") in ("thầy", "cô")):
            continue
        return dip, dip["luon"]
    return None


MO_DAU_DAI = 56             # vế mở đầu dài hơn chừng này chữ cái thì không thêm vế sau


def _ghep(openers, tails, lang, ai, now, gap_lai=False, person=None, trang_trong=False, **chu):
    """Ghép mở đầu + vế sau thành một câu chào hoàn chỉnh."""
    greet = GREET_PHRASE[lang][_period(now)]
    mo = _chon(openers, lang, ai)

    dip = None if gap_lai else _dip_dac_biet(now.date(), person)
    # Độ dài ước chừng của vế mở đầu. Tên người tính khoảng 22 chữ cái; lời chào khách
    # không có tên nên ngắn sẵn, không được cắt mất vế sau của nó.
    dai = len(re.sub(r"\{\w+\}", "", mo.replace("{greet}", greet))) + (22 if "{who}" in mo else 0)
    # Dịp kéo dài nhiều ngày mà chỉ có vài câu: chúc thưa thôi, không thì chính nó
    # lại thành câu lặp.
    if dip and (dip[1] or (dai <= MO_DAU_DAI and random.random() < 0.25)):
        sau = _chon(dip[0][lang], lang, ai)
    else:
        # Thỉnh thoảng dừng ở vế mở đầu: độ dài thay đổi cũng là một phần của "không
        # đơn điệu". Mở đầu quá dài thì luôn dừng — người ta vừa đi vừa nghe, trên
        # 6 giây là đã đi khỏi.
        if dai > MO_DAU_DAI:
            ti_le_dung = 1.0
        elif gap_lai:
            ti_le_dung = 0.5
        else:
            ti_le_dung = 0.3 if dai > 42 or "{who}" not in mo else 0.0
        if random.random() < ti_le_dung:
            sau = ""
        else:
            if trang_trong and lang == "vi":
                tails = [t for t in tails if "{h}" in t]
            sau = _chon(tails, lang, ai)

    cau = f"{mo} {sau}".strip().format(greet=greet, **chu)
    return _capitalize_first(cau)


def _ve_sau(lang, now, *them):
    """Vế sau dùng được lúc này: cả ngày + theo buổi + theo thứ + phần riêng."""
    tails = phrases.TAILS_ANY[lang] + phrases.TAILS_PERIOD[lang][_period(now)]
    tails = tails + phrases.TAILS_WEEKDAY[lang].get(now.weekday(), [])
    for t in them:
        tails = tails + t
    return tails


def build_greeting(person=None, lang=None, now=None, hoan_canh=None):
    """Câu chào hoàn chỉnh. person=None nghĩa là người lạ."""
    lang = lang if lang in LANGS else LANG_DEFAULT
    now = now or datetime.now()

    if person is None:
        return _ghep(
            phrases.OPENERS_NO_NAME[lang]["nguoi_la"],
            _ve_sau(lang, now, phrases.TAILS_GUEST[lang]),
            lang, "__unknown__", now, h="bạn",
        )

    hoan_canh = hoan_canh or _hoan_canh(person, now)
    gap_lai = hoan_canh == "gap_lai"
    tails = phrases.TAILS_AGAIN[lang] if gap_lai else _ve_sau(
        lang, now,
        # Nghỉ nhiều ngày mới quay lại mà nghe "cảm ơn vì một ngày cố gắng" thì vô lý.
        [] if hoan_canh == "lau_ngay" else phrases.TAILS_KNOWN[lang].get(_period(now), []))
    ai = _norm(person["full_name"])

    if la_nguoi_cu(person.get("full_name")):
        return _ghep(phrases.OPENERS_NO_NAME[lang]["nguoi_cu"], tails, lang, ai, now,
                     gap_lai=gap_lai, h="bạn")

    h = _honorific(person, lang)
    trang_trong = h in FORMAL_HONORIFICS
    openers = (phrases.OPENERS_FORMAL_VI if lang == "vi" and trang_trong
               else phrases.OPENERS[lang])[hoan_canh]
    return _ghep(openers, tails, lang, ai, now, gap_lai=gap_lai, person=person,
                 trang_trong=trang_trong, who=_name_with_honorific(person, lang), h=h)


def _name_with_honorific(person, lang):
    """"anh Trung" / "Mr. Trung" — mỗi người giữ đúng xưng hô của mình."""
    h = _honorific(person, lang)
    name = _display_name(person["full_name"], lang)
    # Tiếng Anh để sẵn dấu cách trong xưng hô ("Mr. "), tiếng Việt thì không.
    return f"{h}{name}" if lang == "en" else f"{h} {name}"


def _join_names(parts, lang, extra=0):
    """Nối danh sách tên: "A, B và C", kèm "và N người nữa" khi phải cắt bớt.

    Câu đuôi đã tự mang sẵn từ nối ("và 2 người nữa"), nên khi có nó thì KHÔNG
    thêm từ nối lần nữa — nếu không sẽ ra "…, bạn Tú và và 2 người nữa".
    """
    items = list(parts)
    if not items:
        return ""
    if extra > 0:
        return ", ".join(items) + ", " + LIST_MORE[lang].format(n=extra)
    if len(items) == 1:
        return items[0]
    return ", ".join(items[:-1]) + LIST_JOIN[lang] + items[-1]


def build_group_greeting(people, lang=None, now=None, gap_lai=False):
    """Một câu chào cho NHIỀU người. `people` là danh sách bản ghi trong CSDL.

    Một người thì trả về None để phía gọi dùng mẫu câu riêng lẻ — mẫu riêng lẻ có
    nhiều biến thể hơn và xưng hô đúng cho từng người.
    """
    if not people or len(people) < 2:
        return None
    lang = lang if lang in LANGS else LANG_DEFAULT
    now = now or datetime.now()

    shown = people[:MAX_NAMES_SPOKEN]
    extra = len(people) - len(shown)
    names = _join_names([_name_with_honorific(p, lang) for p in shown], lang, extra)

    # Cố ý xưng "mọi người"/"you all" thay vì lặp lại xưng hô của từng người: một nhóm
    # gồm thầy, chị và bạn thì không có xưng hô chung nào đúng cho cả ba.
    tails = phrases.TAILS_AGAIN[lang] if gap_lai else _ve_sau(lang, now, phrases.TAILS_GROUP[lang])
    ai = ":".join(sorted(_norm(p["full_name"]) for p in people))
    return _ghep(
        phrases.OPENERS_GROUP[lang]["gap_lai" if gap_lai else "dau_ngay"], tails, lang, ai, now,
        gap_lai=gap_lai, who=names, h="mọi người",
        trang_trong=any(_honorific(p, "vi") in FORMAL_HONORIFICS for p in people),
    )


# ==========================  Tổng hợp giọng nói  ==========================

def _audio_token(text, voice, rate):
    """Mã file gộp cả giọng và tốc độ: đổi giọng hay đổi tốc độ phải sinh file mới,
    nếu chỉ băm mỗi nội dung thì file cũ đọc bằng giọng cũ sẽ được dùng lại."""
    seed = f"{voice}|{rate}|{text}"
    return hashlib.sha1(seed.encode("utf-8")).hexdigest()[:16] + ".wav"


def audio_path(token):
    """Đường dẫn file WAV của một mã, hoặc None nếu mã không hợp lệ/chưa có."""
    if not re.fullmatch(r"[0-9a-f]{16}\.wav", token or ""):
        return None
    path = os.path.join(AUDIO_DIR, token)
    return path if os.path.exists(path) else None


def _prune_audio_cache():
    try:
        files = [
            os.path.join(AUDIO_DIR, f)
            for f in os.listdir(AUDIO_DIR)
            if f.endswith(".wav")
        ]
        if len(files) <= MAX_CACHED_FILES:
            return
        files.sort(key=os.path.getmtime)
        for path in files[: len(files) - MAX_CACHED_FILES]:
            os.remove(path)
    except Exception:
        pass


def _synthesize(text, lang):
    """Tạo WAV bằng `say` của macOS. Trả về mã file, hoặc None nếu không tạo được.

    Câu giống nhau (cùng giọng, cùng tốc độ) chỉ tổng hợp một lần rồi dùng lại.
    """
    if sys.platform != "darwin":
        return None  # Trình duyệt sẽ tự đọc bằng Web Speech API.

    voice = VOICES.get(lang, "")
    token = _audio_token(text, voice, SPEECH_RATE)
    os.makedirs(AUDIO_DIR, exist_ok=True)
    path = os.path.join(AUDIO_DIR, token)
    if os.path.exists(path):
        os.utime(path, None)  # đánh dấu vừa dùng để không bị dọn
        return token

    command = ["say"]
    if voice:
        command += ["-v", voice]
    if SPEECH_RATE:
        command += ["-r", SPEECH_RATE]
    command += ["-o", path, "--data-format=LEI16@22050", text]

    try:
        result = subprocess.run(command, capture_output=True, timeout=30)
        if result.returncode != 0:
            message = result.stderr.decode("utf-8", "replace").strip()
            # Máy chưa cài giọng này -> thử lại bằng giọng mặc định của hệ thống.
            if voice and "Voice" in message:
                fallback = ["say", "-o", path, "--data-format=LEI16@22050", text]
                result = subprocess.run(fallback, capture_output=True, timeout=30)
            if result.returncode != 0:
                print(f"⚠️ Không tổng hợp được giọng nói ({lang}): {message}")
                return None
    except Exception as e:
        print(f"⚠️ Lỗi khi chạy `say`: {e}")
        return None

    _prune_audio_cache()
    return token


def _tong_hop_cac_ban(cau):
    """{lang: câu} -> {lang: {"text", "audio"}}, tổng hợp song song.

    Loa chỉ đọc một thứ tiếng nhưng trang web cần cả hai, nên trước đây loa phải chờ
    bản kia tạo xong rồi mới đọc. Câu mới gần như luôn phải tạo tệp mới, nên chạy
    song song để lời chào không chậm đi (đo 29/12/2026: 0,38 giây -> 0,26 giây).
    """
    with ThreadPoolExecutor(max_workers=len(cau)) as pool:
        tep = dict(zip(cau, pool.map(lambda lang: _synthesize(cau[lang], lang), cau)))
    return {lang: {"text": cau[lang], "audio": tep[lang]} for lang in cau}


def _build_variants(person):
    """Dựng câu chào cho từng ngôn ngữ cần thiết.

    Trả về (ngôn ngữ phát ở loa máy, {lang: {"text", "audio"}}).

    Người được khai "lang" riêng thì chỉ sinh đúng ngôn ngữ đó — trình duyệt không
    có bản nào khác để đổi sang, nên ai khai "vi" thì luôn nghe tiếng Việt.
    Còn lại sinh cả hai bản: loa máy đọc LANG_DEFAULT (mặc định tiếng Anh),
    trình duyệt tự chọn theo ngôn ngữ đang đặt của trang web.
    """
    forced = person_lang(person)
    langs = [forced] if forced else list(LANGS)

    now = datetime.now()
    hoan_canh = _hoan_canh(person, now) if person else None
    variants = _tong_hop_cac_ban(
        {lang: build_greeting(person, lang, now, hoan_canh) for lang in langs})

    primary = forced or LANG_DEFAULT
    if primary not in variants:
        primary = langs[0]
    return primary, variants


def _group_variants(people):
    """Dựng câu chào nhóm cho từng ngôn ngữ cần thiết.

    Cả nhóm cùng khai một ngôn ngữ thì chỉ sinh đúng ngôn ngữ đó. Pha trộn — có
    người khai tiếng Việt, người không khai — thì sinh cả hai bản: không có ngôn
    ngữ nào đúng cho mọi người, nên để trình duyệt của từng người tự chọn.
    """
    forced = [person_lang(p) for p in people]
    uniq = set(forced)
    langs = [next(iter(uniq))] if (len(uniq) == 1 and None not in uniq) else list(LANGS)

    now = datetime.now()
    gap_lai = all(_hoan_canh(p, now) == "gap_lai" for p in people)
    variants = _tong_hop_cac_ban(
        {lang: build_group_greeting(people, lang, now, gap_lai) for lang in langs})

    primary = langs[0] if len(langs) == 1 else LANG_DEFAULT
    if primary not in variants:
        primary = langs[0]
    return primary, variants


def _play_local(path):
    """Phát trên loa máy chạy camera.

    Khoá `_speak_lock` bao trọn thời gian phát: mọi đường vào đây — luồng nền lẫn
    nút thử chào trên giao diện — đều phải xếp hàng, nên không bao giờ có hai
    giọng cùng lúc. `afplay` chạy đồng bộ nên giữ khoá đúng bằng độ dài câu chào.
    """
    global _last_spoken_at
    with _speak_lock:
        try:
            subprocess.run(["afplay", path], capture_output=True, timeout=30)
        except Exception as e:
            print(f"⚠️ Không phát được âm thanh: {e}")
        finally:
            with _state_lock:
                _last_spoken_at = time.monotonic()


# ==========================  Lịch sử cho giao diện  ==========================

def _record(person, primary, variants):
    """Ghi một sự kiện chào vào lịch sử.

    `text`/`audio` ở cấp ngoài là bản đang phát ở loa máy — giữ nguyên tên trường
    cũ để chỗ nào chưa biết tới `variants` vẫn chạy đúng.
    """
    global _event_seq
    with _history_lock:
        _event_seq += 1
        event = {
            "id": _event_seq,
            "at": datetime.now().isoformat(timespec="seconds"),
            "lang": primary,
            "text": variants[primary]["text"],
            "audio": variants[primary]["audio"],
            "variants": variants,
            "name": _display_name(person["full_name"]) if person else None,
            "person_code": person.get("person_code") if person else None,
            "known": person is not None,
        }
        _history.append(event)
        del _history[:-MAX_HISTORY]
    return event


def _record_group(people, primary, variants):
    """Ghi MỘT sự kiện cho cả nhóm, kèm đủ tên — kể cả tên không kịp đọc thành tiếng.

    Trang web đọc `name` để hiện ai vừa được chào, nên chỗ này ghép tên lại; còn
    `people` giữ danh sách đầy đủ để sau này muốn hiện từng dòng vẫn có dữ liệu.
    """
    global _event_seq
    with _history_lock:
        _event_seq += 1
        event = {
            "id": _event_seq,
            "at": datetime.now().isoformat(timespec="seconds"),
            "lang": primary,
            "text": variants[primary]["text"],
            "audio": variants[primary]["audio"],
            "variants": variants,
            "name": ", ".join(_display_name(p["full_name"]) for p in people),
            "person_code": None,
            "known": True,
            "people": [
                {"name": _display_name(p["full_name"]), "person_code": p.get("person_code")}
                for p in people
            ],
        }
        _history.append(event)
        del _history[:-MAX_HISTORY]
    return event


def recent(after=None, limit=10):
    """Các câu chào có id > after. after=None nghĩa là 'chỉ lấy id hiện tại'.

    `local_speaker` cho trình duyệt biết loa của máy đặt camera CÓ đang đọc thành
    tiếng hay không. Ai mở trang ngay trên máy đó sẽ nghe hai lần — một từ loa,
    một từ trình duyệt, lệch nhau tới 2,5 giây vì trang hỏi theo chu kỳ — nghe
    đúng như hai người cùng nói. Người xem từ xa thì vẫn cần trình duyệt đọc.
    Trang tự quyết dựa vào cờ này; xem stream/page.tsx.
    """
    with _history_lock:
        last_id = _event_seq
        if after is None:
            return {"last_id": last_id, "greetings": [], "local_speaker": SPEAK_LOCAL}
        items = [e for e in _history if e["id"] > after][-limit:]
    return {"last_id": last_id, "greetings": items, "local_speaker": SPEAK_LOCAL}


# ==========================  Luồng nền  ==========================

def _group_state(group):
    """Hàng đợi + luồng đọc của một vùng loa, tạo lần đầu khi cần."""
    with _groups_lock:
        st = _groups.get(group)
        if st is None:
            st = {"queue": queue.Queue(maxsize=64), "thread": None, "last_known_at": 0.0}
            _groups[group] = st
        return st


def _handle_batch(keys, group=devices.LOCAL_GROUP, speak_local=True):
    """Chào MỘT LƯỢT cho tất cả những người vừa được chốt danh tính cùng lúc, TRONG
    CÙNG MỘT VÙNG LOA.

    Bốn quy tắc, theo đúng thứ tự:

      1. Ai còn trong thời gian nghỉ (vừa được chào xong ở chính vùng này) thì bỏ
         khỏi lượt này — nhưng KHÔNG chặn những người còn lại.
      2. Còn từ hai người quen -> một câu gộp: "Chào buổi sáng anh Trung, anh Tú
         và chị Lan". Còn đúng một người quen -> dùng mẫu câu riêng lẻ, phong phú
         hơn và xưng hô đúng của riêng người đó.
      3. Trong lượt có người quen thì BỎ QUA người lạ. Đứng cạnh nhau mà chào
         "xin chào" trống không ngay sau khi vừa gọi tên người bên cạnh nghe rất
         kỳ, và người lạ đó thường chính là người quen ở khung hình mà mô hình
         tụt độ tin cậy.
      4. Cả lượt chỉ toàn người lạ -> đúng một câu chào chung, dù có bao nhiêu người.

    `speak_local=False` nghĩa là vùng này chưa có loa ở hiện trường: vẫn dựng câu
    và ghi lại để trang web phát được, chỉ không đọc ra loa máy chủ — đọc ở đó là
    đọc nhầm phòng.
    """
    now = time.monotonic()
    directory = _fetch_directory()
    st = _group_state(group)

    # Kho khuôn mặt biết tên này mà danh bạ đệm thì không: gần như chắc chắn là
    # người VỪA được thêm — danh bạ nạp trước lúc tạo hồ sơ và chỉ làm mới sau
    # DIRECTORY_TTL (5 phút). Nạp lại ngay rồi tra lần nữa. Lỗi thật ngày
    # 29/9/2026: thêm Ly Van Khanh, train xong ra camera thử luôn, bị chào
    # "người lạ" 5 lần liền vì danh bạ còn là bản trước khi có anh ấy.
    if any(k != "__unknown__" and k not in directory for k in keys):
        directory = _nap_lai_danh_ba_khi_thieu(directory)

    known, unknown_present = [], False
    seen_keys = set()
    for key in keys:
        if key in seen_keys:
            continue
        seen_keys.add(key)
        if key == "__unknown__":
            unknown_present = True
            continue
        person = directory.get(key)
        if person is None:
            # Kho khuôn mặt có tên này nhưng CSDL thì không — người đã bị xoá mà
            # kho chưa dựng lại. Chào chung thay vì im lặng.
            print(f"⚠️ '{key}' có trong kho khuôn mặt nhưng không có trong CSDL "
                  "— nên chạy lại phần ghi danh.")
            unknown_present = True
            continue
        known.append((key, person))

    def ck(key):
        return f"{group}|{key}"

    with _state_lock:
        fresh = [(k, p) for k, p in known if now - _last_greeted.get(ck(k), -1e9) >= COOLDOWN]

        if not fresh:
            greet_unknown = (
                unknown_present
                and not known
                and now - _last_greeted.get(ck("__unknown__"), -1e9) >= COOLDOWN_UNKNOWN
                and now - st["last_known_at"] >= UNKNOWN_SUPPRESS_AFTER_KNOWN
            )
            if not greet_unknown:
                return None
            _last_greeted[ck("__unknown__")] = now
        else:
            for k, _p in fresh:
                _last_greeted[ck(k)] = now
            st["last_known_at"] = now

    # Chừa khoảng lặng, tính từ lúc câu TRƯỚC kết thúc. Chỉ có nghĩa với vùng thật
    # sự phát ra loa máy chủ; vùng khác phát ở loa khác nên không cần chờ.
    if speak_local:
        with _state_lock:
            gap = MIN_GAP_BETWEEN_GREETINGS - (time.monotonic() - _last_spoken_at)
        if gap > 0:
            time.sleep(min(gap, MIN_GAP_BETWEEN_GREETINGS))

    people = [p for _k, p in fresh]
    # "Người cũ N" chưa có tên thật: có người được gọi tên trong lượt thì chào
    # người đó thôi; chỉ toàn người cũ thì một câu "rất vui gặp lại" chung.
    co_ten = [p for p in people if not la_nguoi_cu(p.get("full_name"))]
    people = co_ten if co_ten else people[:1]
    if not people:
        primary, variants = _build_variants(None)
        event = _record(None, primary, variants)
        ai = "người lạ"
    elif len(people) == 1:
        primary, variants = _build_variants(people[0])
        event = _record(people[0], primary, variants)
        ai = people[0]["full_name"]
    else:
        primary, variants = _group_variants(people)
        event = _record_group(people, primary, variants)
        ai = f"{len(people)} người: " + ", ".join(x["full_name"] for x in people)

    if people:
        _ghi_da_gap(people)     # sau khi dựng câu, để câu này còn biết lần gặp TRƯỚC

    event["speaker_group"] = group
    print(f"👋 [{group}] Chào {ai} [{primary}]: {event['text']}")

    if SPEAK_LOCAL and speak_local and event["audio"]:
        path = os.path.join(AUDIO_DIR, event["audio"])
        if os.path.exists(path):
            _play_local(path)

    return event


def _worker(group, speak_local):
    """Gom những người được chốt danh tính gần nhau vào cùng một lượt chào.

    Một luồng cho MỖI vùng loa. Người đầu tiên mở cửa sổ chờ; mỗi người tới sau nới
    thêm một nhịp, nhưng tổng thời gian chờ không vượt BATCH_MAX_WAIT. Nhờ vậy hai
    webcam cùng cắm vào iMac nhận ra hai người trong cùng khoảnh khắc sẽ ra đúng
    MỘT câu chào, còn camera ở phòng khác thì chào riêng, không phải chờ ai.
    """
    q = _group_state(group)["queue"]
    while True:
        try:
            first, _wall = q.get()
        except Exception:
            continue
        q.task_done()

        batch = [first]
        opened = time.monotonic()
        soft_deadline = opened + BATCH_WINDOW
        try:
            while True:
                remaining = min(soft_deadline, opened + BATCH_MAX_WAIT) - time.monotonic()
                if remaining <= 0:
                    break
                try:
                    key, _w = q.get(timeout=remaining)
                except queue.Empty:
                    break
                q.task_done()
                batch.append(key)
                soft_deadline = time.monotonic() + BATCH_WINDOW

            _handle_batch(batch, group, speak_local)
        except Exception as e:
            import traceback
            print(f"❌ Lỗi trong luồng chào hỏi ({group}): {e}")
            traceback.print_exc()


def _ensure_worker(group=devices.LOCAL_GROUP, speak_local=True):
    st = _group_state(group)
    with _worker_lock:
        if st["thread"] is None or not st["thread"].is_alive():
            st["thread"] = threading.Thread(
                target=_worker, args=(group, speak_local), daemon=True,
                name=f"greeting-{group}",
            )
            st["thread"].start()
    return st


# ==========================  Điểm gọi từ luồng quay  ==========================

def notify_tracks(announcements, camera_id=None, group=None, speak_local=True):
    """Gọi từ luồng quay khi có người VỪA được chốt danh tính. Trả về ngay lập tức.

    `announcements` do bộ bám theo khuôn mặt sinh ra (xem face_tracker.py): mỗi
    người bước vào khung hình chỉ sinh đúng một mục, sau khi đã bỏ phiếu qua vài
    khung hình. Nhờ vậy chỗ này không còn phải tự đoán "đã thấy đủ chưa" bằng
    cách đếm lần xuất hiện — việc đó thuộc về bộ bám theo, nơi có đủ thông tin.

    `group` là VÙNG LOA của camera (xem enroll/devices.speaker_group). Chỉ những
    camera cùng vùng mới gộp chung một câu chào; camera ở vùng khác chào độc lập
    và song song, vì tiếng phát ở bộ loa khác.

    `camera_id` là BẮT BUỘC khi chạy nhiều camera. Mỗi camera có bộ bám vết riêng
    và mỗi bộ đánh số từ đầu, nên mã 3 ở camera này và mã 3 ở camera kia là hai
    người khác nhau. Không gắn thêm mã camera thì người thứ hai bị coi là "đã chào
    rồi" và im lặng biến mất — đúng cái bỏ sót cần tránh.
    """
    if not announcements:
        return

    group = group or devices.LOCAL_GROUP
    st = _ensure_worker(group, speak_local)
    q = st["queue"]
    now = time.monotonic()
    prefix = f"{camera_id}:" if camera_id else ""

    keys = []
    with _state_lock:
        # Dọn các mã bám theo cũ để bảng không phình ra vô hạn sau nhiều giờ chạy.
        for track_id in [k for k, t in _seen_tracks.items() if now - t > 3600]:
            del _seen_tracks[track_id]

        for item in announcements:
            track_id = f"{prefix}{item.get('track_id')}"
            if track_id in _seen_tracks:
                continue
            _seen_tracks[track_id] = now

            name = item.get("name")
            keys.append("__unknown__" if (not item.get("known") or _is_anonymous(name))
                        else _norm(name))

    for key in keys:
        # Hàng đợi chứa TỪNG NGƯỜI, không phải từng câu chào — luồng nền gom cả
        # nhóm lại rồi mới đọc. Ngưỡng vì thế tính theo số người, và phải rộng hơn
        # một nhóm đông nhất có thể vào cùng lúc, nếu không lại bỏ sót người.
        if q.qsize() >= MAX_PENDING:
            print(f"⚠️ Bỏ qua lời chào cho '{key}': hàng đợi vùng {group} đã {MAX_PENDING} người.")
            break
        try:
            q.put_nowait((key, time.time()))
        except queue.Full:
            break


def reload_config():
    """Nạp lại greeting_names.json và danh sách người trong CSDL."""
    _load_name_overrides(force=True)
    directory = _fetch_directory(force=True)
    return {"people": len(directory), "name_overrides": len(_name_overrides)}


def speak_now(full_name=None, lang=None):
    """Phát thử một câu chào — dùng để kiểm tra loa/giọng đọc mà không cần camera.

    full_name=None hoặc không có trong CSDL thì đọc câu chào người lạ.
    lang ép ngôn ngữ phát ở loa máy, bỏ trống thì theo quy tắc bình thường.
    """
    _ensure_worker(devices.LOCAL_GROUP, True)
    directory = _fetch_directory()
    person = directory.get(_norm(full_name)) if full_name else None

    primary, variants = _build_variants(person)
    if lang in variants:
        primary = lang
    event = _record(person, primary, variants)

    if SPEAK_LOCAL and event["audio"]:
        path = os.path.join(AUDIO_DIR, event["audio"])
        if os.path.exists(path):
            threading.Thread(target=_play_local, args=(path,), daemon=True).start()

    return event
