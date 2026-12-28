"""Số camera trong cấu hình -> đúng thiết bị vật lý trên macOS.

VẤN ĐỀ CÓ THẬT, ĐÃ ĐO
cv2.VideoCapture(0) KHÔNG có nghĩa là "webcam tích hợp", và tệ hơn: thứ tự đánh
số của OpenCV KHÔNG trùng thứ tự AVFoundation liệt kê thiết bị. Đo trên chính máy
iMac này, trong cùng một tiến trình:

    AVFoundation :  FaceTime HD  |  USB Camera VID:1133  |  2K Web Camera
    OpenCV       :  2K Web Camera |  USB Camera VID:1133  |  FaceTime HD

Đúng thứ tự ngược nhau. Nghĩa là mọi cách suy ra "camera 0 là cái nào" bằng cách
đọc tên từ AVFoundation đều cho kết quả SAI — và sai lặng lẽ, chỉ lộ ra khi có
người nhìn màn hình và thấy nhầm phòng. Đã mất một buổi vì đúng chỗ này.

Còn một cái bẫy nữa: gọi liệt kê thiết bị từ một tiến trình vừa sinh ra (ví dụ
chạy một chương trình phụ rồi đọc kết quả) thì thứ tự trả về thay đổi giữa các
lần gọi. Trong cùng một tiến trình sống lâu thì ổn định. Vì vậy tệp này hỏi
AVFoundation TRỰC TIẾP qua pyobjc, không chạy chương trình phụ.

CÁCH GIẢI: ĐO, KHÔNG ĐOÁN
Không suy diễn thứ tự nữa. Mỗi thiết bị có một độ phân giải tối đa riêng, đọc
được từ AVFoundation mà không cần mở camera. Lúc hiệu chỉnh, mở lần lượt từng số
của OpenCV, xin độ phân giải thật lớn rồi xem nó trả về bao nhiêu — con số đó chỉ
đích danh thiết bị. Kết quả lưu lại ở .tunnel/camera-map.json và chỉ đo lại khi
tập thiết bị đang cắm thay đổi.

SỐ LOGIC
Số ghi trong cơ sở dữ liệu là số logic do người dùng quy ước, mặc định:
    0 = webcam tích hợp, 1 trở đi = camera USB cắm ngoài
Ghim cứng bằng biến môi trường khi muốn tự chỉ định (uniqueID, một đoạn tên, hoặc
từ khoá "builtin"):

    CAMERA_DEVICE_ORDER="builtin,2K Web Camera,USB Camera VID:1133"

Xem bảng đối chiếu: GET /cameras/devices — đo lại: POST /cameras/calibrate
"""
import json
import os
import subprocess
import sys
import threading
import time

_HERE = os.path.dirname(os.path.abspath(__file__))
_ROOT = os.path.dirname(os.path.dirname(_HERE))
_MAP_PATH = os.path.join(_ROOT, ".tunnel", "camera-map.json")

_CACHE_TTL = 5.0
_cache = {"at": 0.0, "devices": [], "source": "chưa dò"}
_lock = threading.Lock()
_calib = {"loaded": False, "signature": None, "by_uid": {}}


# ---------------------------------------------------------------- liệt kê

def _bom_vong_lap_su_kien():
    """Cho AVFoundation kịp xử lý tin "vừa cắm thêm camera".

    ĐÂY LÀ CHỖ ĐÃ LÀM MẤT MỘT BUỔI, 18/8/2026. Danh sách thiết bị của
    AVFoundation KHÔNG được đọc lại mỗi lần gọi: nó là một sổ đăng ký nội bộ, chỉ
    thay đổi khi tiến trình xử lý thông báo cắm/rút — mà thông báo chỉ được giao
    khi có vòng lặp sự kiện chạy. uvicorn không có vòng lặp đó, nên sổ đăng ký
    ĐÓNG BĂNG ở đúng thời điểm tiến trình khởi động.

    Hậu quả đo được: người dùng rút camera ra cắm lại, máy chủ AI vẫn báo chỉ có 2
    thiết bị và vẫn đọc mã định danh của CỔNG USB CŨ, trong khi `system_profiler`
    và một tiến trình python mới tinh đều thấy đủ 3. Nhìn từ ngoài y hệt như
    camera hỏng, nên rất dễ đi chữa nhầm phần cứng. Không phải lỗi API cũ:
    `devicesWithMediaType_` và `AVCaptureDeviceDiscoverySession` cho kết quả y hệt
    nhau — cái sai là tiến trình không bao giờ nghe tin.

    Quay vòng lặp một nhịp rất ngắn là đủ để nhận hết tin đang chờ. Rẻ (vài
    mili-giây) và chỉ chạy khi liệt kê, không nằm trong đường quay hình.
    """
    try:
        from CoreFoundation import CFRunLoopRunInMode, kCFRunLoopDefaultMode
    except ImportError:
        return
    try:
        # Lặp vài nhịp: một nhịp chỉ vét được số tin đang xếp hàng lúc đó, mà tin
        # cắm thiết bị thường tới thành chuỗi.
        for _ in range(5):
            CFRunLoopRunInMode(kCFRunLoopDefaultMode, 0.02, False)
    except Exception:
        pass


def _from_avfoundation():
    """Hỏi thẳng AVFoundation trong chính tiến trình này (ổn định)."""
    try:
        import AVFoundation as AV
        import CoreMedia
    except ImportError:
        return None
    _bom_vong_lap_su_kien()
    try:
        out = []
        for d in AV.AVCaptureDevice.devicesWithMediaType_(AV.AVMediaTypeVideo):
            best = (0, 0)
            for f in d.formats():
                dm = CoreMedia.CMVideoFormatDescriptionGetDimensions(f.formatDescription())
                if dm.width * dm.height > best[0] * best[1]:
                    best = (int(dm.width), int(dm.height))
            out.append({
                "name": str(d.localizedName()),
                "unique_id": str(d.uniqueID()),
                "builtin": str(d.deviceType()) == "AVCaptureDeviceTypeBuiltInWideAngleCamera",
                "max_width": best[0],
                "max_height": best[1],
            })
        return out
    except Exception:
        return None


def _from_system_profiler():
    """Dự phòng khi thiếu pyobjc: đủ để hiện danh sách, KHÔNG đủ để hiệu chỉnh.

    Không có độ phân giải tối đa nên không nhận dạng được số của OpenCV; lúc đó
    hệ thống giữ nguyên số trong cấu hình chứ không tự đổi.
    """
    try:
        raw = subprocess.run(
            ["system_profiler", "-json", "SPCameraDataType"],
            check=True, capture_output=True, timeout=20,
        ).stdout
        items = json.loads(raw).get("SPCameraDataType") or []
    except Exception:
        return None
    out = []
    for it in items:
        name = it.get("_name") or ""
        model = it.get("spcamera_model-id") or ""
        out.append({
            "name": name,
            "unique_id": it.get("spcamera_unique-id") or "",
            "builtin": "facetime" in (name + model).lower(),
            "max_width": 0,
            "max_height": 0,
        })
    return out


def list_devices(force=False):
    if sys.platform != "darwin":
        return []
    now = time.monotonic()
    with _lock:
        if not force and _cache["devices"] and now - _cache["at"] < _CACHE_TTL:
            return _cache["devices"]
        devices = _from_avfoundation()
        source = "avfoundation"
        if devices is None:
            devices = _from_system_profiler() or []
            source = "system_profiler" if devices else "không dò được"
        _cache["devices"], _cache["source"], _cache["at"] = devices, source, now
        return devices


def signature(devices=None):
    """Dấu hiệu của tập thiết bị đang cắm. Đổi dấu hiệu = phải đo lại."""
    devices = list_devices() if devices is None else devices
    return "|".join(sorted(d["unique_id"] for d in devices))


# ---------------------------------------------------------------- thứ tự logic

def _match(device, token):
    token = token.strip().lower()
    if not token:
        return False
    if token == "builtin":
        return bool(device.get("builtin"))
    if (device.get("unique_id") or "").lower() == token:
        return True
    return token in (device.get("name") or "").lower()


def logical_order(devices=None):
    devices = list_devices() if devices is None else devices
    if not devices:
        return []
    raw = (os.environ.get("CAMERA_DEVICE_ORDER") or "").strip()
    if raw:
        ordered, used = [], set()
        for token in raw.split(","):
            for d in devices:
                if d["unique_id"] in used or not _match(d, token):
                    continue
                ordered.append(d)
                used.add(d["unique_id"])
                break
        # Thiết bị không được nhắc tên vẫn phải có chỗ, nếu không thì cắm thêm
        # camera là nó biến mất khỏi hệ thống mà không báo gì.
        ordered += [d for d in devices if d["unique_id"] not in used]
        return ordered
    builtin = [d for d in devices if d.get("builtin")]
    return builtin + [d for d in devices if not d.get("builtin")]


# ---------------------------------------------------------------- hiệu chỉnh

def _load_map():
    if _calib["loaded"]:
        return
    _calib["loaded"] = True
    try:
        with open(_MAP_PATH, encoding="utf-8") as f:
            data = json.load(f)
        _calib["signature"] = data.get("signature")
        _calib["by_uid"] = {k: int(v) for k, v in (data.get("by_uid") or {}).items()}
    except Exception:
        _calib["signature"], _calib["by_uid"] = None, {}


def is_calibrated(devices=None):
    """Bảng đo có ĐẦY ĐỦ cho tập thiết bị đang cắm hay không.

    Phải đòi đủ, không chỉ đòi "có". Một lần đo hụt — ví dụ tiến trình cũ chưa nhả
    hết camera lúc khởi động lại — để lại bảng chỉ có một thiết bị, và nếu chấp
    nhận bảng đó thì những camera còn lại âm thầm rơi về đánh số thô, tức là mở
    nhầm máy. Đã xảy ra đúng như vậy: đo ra mỗi FaceTime, còn webcam 2K thì không.
    """
    _load_map()
    devices = list_devices() if devices is None else devices
    if not devices or _calib["signature"] != signature(devices):
        return False
    return all(d["unique_id"] in _calib["by_uid"] for d in devices)


def _probe_size(idx, want=None):
    """Mở camera số `idx`, xin độ phân giải `want`, trả về kích thước thật nhận được.

    MỞ LẠI cho MỖI lần thử chứ không dùng lại cùng một handle: xin một chế độ mà
    máy không đáp ứng được sẽ để lại phiên quay ở trạng thái hỏng, và lần xin tiếp
    theo trên chính handle đó không bao giờ ra khung hình nữa — webcam 2K im lặng
    đúng như vậy, làm nó không bao giờ được nhận ra.

    Cũng phải chờ rộng tay: đổi chế độ trên webcam USB mất tới hơn một giây.
    """
    import cv2

    cap = cv2.VideoCapture(idx, cv2.CAP_AVFOUNDATION)
    try:
        if not cap.isOpened():
            return None
        if want:
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, want[0])
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, want[1])
        time.sleep(0.7)
        for _ in range(10):
            ok, frame = cap.read()
            if ok and frame is not None:
                return frame.shape[1], frame.shape[0]
            time.sleep(0.2)
        return None
    finally:
        cap.release()
        time.sleep(0.3)


def calibrate(max_indexes=None):
    """Đo xem mỗi số của OpenCV ứng với thiết bị nào.

    CÁCH ĐO: xin đúng độ phân giải tối đa của từng thiết bị, thử từ máy "khoẻ"
    nhất xuống. Máy nào trả về ĐÚNG con số đã xin thì chính là nó — webcam 2K nhận
    2560x1440, còn FaceTime thì không, nên không thể nhầm.

    KHÔNG xin một con số thật lớn rồi xem trả về bao nhiêu như trước: webcam 2K
    nhận yêu cầu 4096x2160 xong đứng luôn, mở được mà không ra khung hình nào, và
    thế là bảng đo thiếu hẳn một máy.

    MỞ TỪNG CAMERA nên KHÔNG được gọi lúc đang quay — thiết bị đang bận sẽ mở hỏng
    và bị bỏ sót. Gọi lúc máy chủ vừa khởi động, hoặc qua POST /cameras/calibrate.
    """
    import cv2

    devices = list_devices(force=True)
    if not devices:
        return {"status": "error", "detail": "Không thấy camera nào."}
    if any(d["max_width"] == 0 for d in devices):
        return {"status": "error",
                "detail": "Thiếu pyobjc nên không đọc được độ phân giải tối đa. "
                          "Cài bằng: pip install pyobjc-framework-AVFoundation"}

    by_res = {}
    for d in devices:
        by_res.setdefault((d["max_width"], d["max_height"]), []).append(d)
    trung = [f"{w}x{h}" for (w, h), ds in by_res.items() if len(ds) > 1]
    if trung:
        return {"status": "error",
                "detail": f"Có nhiều camera cùng độ phân giải tối đa ({', '.join(trung)}) "
                          f"nên không phân biệt được bằng cách đo. Hãy ghim tay bằng "
                          f"CAMERA_DEVICE_ORDER và giữ nguyên số trong cấu hình."}

    # Gộp với bảng cũ chứ không xoá trắng: camera đang bận thì không đo lại được,
    # nhưng vị trí đã biết từ trước vẫn còn đúng — xoá đi là mất luôn.
    _load_map()
    cu = _calib["by_uid"] if _calib["signature"] == signature(devices) else {}
    by_uid = {k: v for k, v in cu.items() if any(d["unique_id"] == k for d in devices)}
    ket_qua = []

    # Máy "khoẻ" nhất thử trước: chỉ đúng máy đó mới nhận nổi độ phân giải của nó.
    thu_tu = sorted(devices, key=lambda d: -(d["max_width"] * d["max_height"]))

    # Chỉ quét đúng số thiết bị đang có. Quét quá là hàng loạt lần mở hỏng, mỗi lần
    # tốn hàng giây — trước đây làm cả vòng đo mất gần 30 giây.
    tong = len(devices) if max_indexes is None else min(max_indexes, len(devices))
    for idx in range(tong):
        if idx in by_uid.values():
            continue
        if _probe_size(idx) is None:
            ket_qua.append({"opencv_index": idx, "do_phan_giai": "-",
                            "thiet_bi": "KHÔNG MỞ ĐƯỢC (thiết bị đang bận?)"})
            continue

        trung_khop = None
        for d in thu_tu:
            if d["unique_id"] in by_uid:
                continue
            want = (d["max_width"], d["max_height"])
            if _probe_size(idx, want) == want:
                trung_khop = d
                break

        if trung_khop is None:
            ket_qua.append({"opencv_index": idx, "do_phan_giai": "-",
                            "thiet_bi": "không nhận ra là máy nào"})
            continue
        by_uid[trung_khop["unique_id"]] = idx
        ket_qua.append({
            "opencv_index": idx,
            "do_phan_giai": f"{trung_khop['max_width']}x{trung_khop['max_height']}",
            "thiet_bi": trung_khop["name"],
        })
        if len(by_uid) == len(devices):
            break

    thieu = [d["name"] for d in devices if d["unique_id"] not in by_uid]
    sig = signature(devices)
    _calib["signature"], _calib["by_uid"], _calib["loaded"] = sig, by_uid, True
    try:
        os.makedirs(os.path.dirname(_MAP_PATH), exist_ok=True)
        with open(_MAP_PATH, "w", encoding="utf-8") as f:
            json.dump({"signature": sig, "by_uid": by_uid,
                       "do_luc": time.strftime("%F %T")}, f, ensure_ascii=False, indent=2)
    except OSError:
        pass
    return {
        "status": "ok" if not thieu else "incomplete",
        "so_thiet_bi_nhan_ra": len(by_uid),
        "chua_do_duoc": thieu,
        "chi_tiet": ket_qua,
    }


# ---------------------------------------------------------------- tra cứu

def resolve_index(logical):
    """Đổi số logic trong cấu hình sang số OpenCV cần dùng.

    Chưa hiệu chỉnh thì trả lại chính con số đó. CỐ Ý không tự hiệu chỉnh ở đây:
    hàm này chạy ngay trước lúc mở camera, mà hiệu chỉnh thì phải mở lần lượt mọi
    camera — làm vậy sẽ giành mất thiết bị của chính luồng đang định quay.
    """
    if sys.platform != "darwin":
        return logical
    try:
        logical = int(logical)
    except (TypeError, ValueError):
        return logical
    devices = list_devices(force=True)
    _load_map()
    order = logical_order(devices)
    if not (0 <= logical < len(order)):
        return logical
    # Dùng phần bảng đã biết kể cả khi đo chưa đủ: biết được thiết bị nào thì trả
    # đúng thiết bị đó, còn lại mới rơi về đánh số thô.
    if _calib["signature"] == signature(devices):
        return _calib["by_uid"].get(order[logical]["unique_id"], logical)
    return logical


def device_known(logical):
    """Đã biết chắc số logic này ứng với thiết bị nào chưa?

    True  = có trong bảng đo, mở là đúng máy.
    False = ĐÃ đo tập thiết bị này nhưng máy này thì chưa nhận ra — đừng mở, vì
            con số thô rất dễ trỏ trúng thiết bị của camera khác.
    None  = chưa đo lần nào (máy khác, hoặc thiếu pyobjc) -> cứ mở như trước.
    """
    if sys.platform != "darwin":
        return None
    try:
        logical = int(logical)
    except (TypeError, ValueError):
        return None
    devices = list_devices()
    if not devices:
        return None
    _load_map()
    if _calib["signature"] != signature(devices) or not _calib["by_uid"]:
        return None
    order = logical_order(devices)
    if not (0 <= logical < len(order)):
        return None
    return order[logical]["unique_id"] in _calib["by_uid"]


def describe():
    devices = list_devices(force=True)
    order = logical_order(devices)
    calibrated = is_calibrated(devices)
    return {
        "platform": sys.platform,
        "source": _cache["source"],
        "pinned": bool((os.environ.get("CAMERA_DEVICE_ORDER") or "").strip()),
        "calibrated": calibrated,
        "devices": [
            {
                "logical_index": n,
                "opencv_index": _calib["by_uid"].get(d["unique_id"]) if calibrated else n,
                "name": d["name"],
                "unique_id": d["unique_id"],
                "builtin": bool(d.get("builtin")),
                "max_resolution": f"{d['max_width']}x{d['max_height']}" if d["max_width"] else "?",
            }
            for n, d in enumerate(order)
        ],
    }
