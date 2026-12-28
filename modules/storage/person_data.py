from collections import defaultdict
from datetime import datetime, timezone
import os
import requests
import cloudinary
import cloudinary.uploader
import io
import cv2

from ..multi_task import face_quality, stranger_registry
from . import video_audit

# Vắng mặt bao nhiêu giây thì tính là một lượt xuất hiện MỚI.
#
# Trước đây là 2 giây — quá ngắn. Người quay đầu đi một nhịp, hoặc bộ dò hụt mặt
# vài khung, là bị cắt thành hai lượt. Đo ngày 26/8/2026: một người đứng trước
# camera 90 giây sinh ra ba bản ghi rời rạc. 30 giây gộp được những lần hụt ngắn
# mà vẫn tách được hai lần ghé thăm thật sự khác nhau.
APPEARANCE_GAP_SECONDS = float(os.environ.get("APPEARANCE_GAP_SECONDS", "30"))


def group_unique_actions_by_person(data_frames, gap_threshold=None):
    # Bước 1: Flatten frames: List[List[Dict]] → List[Dict]
    # data = []
    # for data_frame in data_frames:

    #     data.extend(data_frame)

    if gap_threshold is None:
        gap_threshold = APPEARANCE_GAP_SECONDS

    data = []
    for frame in data_frames:
        image = frame['image']
        # Khung SẠCH (chưa vẽ khung/tên lên) để cắt mặt. Dữ liệu cũ không có khoá
        # này thì lùi về dùng ảnh đã vẽ — vẫn hơn là không có ảnh nào.
        clean = frame.get('clean', image)
        for info in frame['person_infos']:
            item = info.copy()      # copy() giữ nguyên face_box, score, settled
            item['image'] = image
            item['clean'] = clean
            data.append(item)

    # Bước 1b: NHÃN CUỐI CỦA VẾT (10/11/2026). Một vết có thể bị chốt "người lạ"
    # lúc mới bước vào rồi vài giây sau mới nhận ra là ai (bộ bám vết kiểm lại
    # người lạ mỗi 5 khung). Quyết định cuối cùng của vết áp cho MỌI khung của vết,
    # để cả lượt mang đúng tên chứ không tách thành "Người lạ N" + tên thật.
    # Chỉ ghi đè nhãn chưa nhận ra — không bao giờ đổi một cái tên đã chốt.
    cuoi = {}
    for e in sorted(data, key=lambda x: x['timestamp']):
        tid = e.get('track_id')
        if tid is not None and e.get('name'):
            cuoi[tid] = e['name']
    for e in data:
        ten = cuoi.get(e.get('track_id'))
        if ten and ten != e['name'] and _chua_nhan_ra(e['name']):
            e['name'] = ten

    # Bước 2: Gom theo name
    person_data = defaultdict(list)
    for entry in data:
        person_data[entry['name']].append(entry)

    result = {}

    for person, actions in person_data.items():
        # Sắp xếp theo thời gian
        actions.sort(key=lambda x: x['timestamp'])

        grouped = []
        current_group = {
            "start_time": None,
            "end_time": None,
            "actions": [],
            "image": None
        }

        seen_actions = set()
        previous_time = None

        for entry in actions:
            current_time = datetime.fromisoformat(entry['timestamp'].replace("Z", "+00:00"))

            is_new_segment = (
                previous_time is None or 
                (current_time - previous_time).total_seconds() > gap_threshold
            )

            if is_new_segment:
                if current_group["start_time"]:
                    grouped.append(current_group)
                current_group = {
                    "start_time": entry["timestamp"],
                    "end_time": entry["timestamp"],
                    "actions": [],
                    "image": entry["image"],
                    # Ứng viên để cắt mặt: giữ nhiều khung rồi chọn ảnh rõ nhất,
                    # chứ lấy đúng khung đầu tiên thì hay trúng lúc người ta còn
                    # đang bước vào, mặt nghiêng hoặc nhoè.
                    "faces": []
                }
                seen_actions = set()

            current_group["end_time"] = entry["timestamp"]
            if entry.get("face_box") is not None:
                current_group["faces"].append({
                    "image": entry.get("clean", entry["image"]),
                    "face_box": entry["face_box"],
                    "score": entry.get("score") or 0.0,
                    # Điểm tin cậy của BỘ DÒ và 5 điểm mốc. Hai thứ này mới trả lời
                    # được "đây có thật là một khuôn mặt, và có đầy đủ không";
                    # `score` ở trên là điểm NHẬN DIỆN, với người lạ thì gần 0.
                    "det_score": entry.get("det_score") or 0.0,
                    "kps": entry.get("kps"),
                })

            if entry["action"] not in seen_actions:
                current_group["actions"].append(entry["action"])
                seen_actions.add(entry["action"])

            previous_time = current_time

        if current_group["start_time"]:
            grouped.append(current_group)

        result[person] = grouped

    return result

def query_person_by_name(base_url, full_name):
    """Tìm người trong CSDL theo tên. Luôn trả về (person_id, person_code).

    Không tìm thấy thì lùi dần sang bản ghi giữ chỗ "Guest" rồi "Unknown"; hết
    cách thì trả (None, None).

    Trước đây phần lùi này viết bằng đệ quy gọi lại chính nó với "Unknown". Nếu
    trong CSDL KHÔNG có người tên "Unknown" (bản ghi giữ chỗ này từng bị xoá) thì
    nó gọi lại vô hạn: bắn khoảng 1000 request vào Backend rồi ném RecursionError,
    làm hỏng cả lượt upload — đoạn video có người không lên được Cloudinary và
    file mp4 nằm lại trên đĩa.
    """
    candidates = [full_name]
    if "guest" in (full_name or "").lower():
        candidates = ["Guest"]
    for placeholder in ("Guest", "Unknown"):
        if placeholder not in candidates:
            candidates.append(placeholder)

    for name in candidates:
        try:
            response = requests.get(f"{base_url}/people", params={"full_name": name}, timeout=10)
            if response.status_code != 200:
                continue
            data = response.json().get("data") or []
            if data:
                return data[0]["_id"], data[0]["person_code"]
        except Exception as e:
            print(f"❌ Lỗi trong hàm query_person_by_name ({name}): {str(e)}")

    print(f"⚠️ Không tìm được người nào khớp '{full_name}', kể cả bản ghi giữ chỗ Guest/Unknown.")
    return None, None

# Nhãn máy AI phát ra (multi_task/config.py LABELS_ACTION) -> TÊN hành vi trong CSDL.
#
# Trước 2/10/2026 nhãn thô được đem đi tìm thẳng: "WAVING_2HANDS" không khớp
# "Waving 2 hands" (gạch dưới, chữ dính liền), nên CHƯA MỘT lượt xuất hiện nào
# từng được gắn hành vi. Tìm lại dùng biểu thức chính quy KHÔNG neo đầu cuối, nên
# "Fight" còn khớp nhầm cả "Fighting" lẫn bản ghi rác "FIght".
#
# Nhãn không có trong bảng thì thử dạng "chữ hoa đầu, gạch dưới thành dấu cách"
# (JUMPING_JACKS -> "Jumping jacks"), để thêm hành vi trên web là dùng được ngay.
NHAN_HANH_VI = {
    "WAVING_2HANDS": "Waving 2 hands",
    "WAVING_1HAND": "Waving 1 hand",
    "CLAPPING_HANDS": "Clapping hands",
    "JUMPING": "Jumping",
    "JUMPING_JACKS": "Jumping jacks",
    "BOXING": "Boxing",
}
KHONG_HANH_DONG = {"", "NOACTION", "NO_ACTION", "NONE"}

# Tên -> (_id hoặc None, lúc tra). Mỗi bản ghi xuất hiện trước đây gọi một lần
# HTTP cho MỖI nhãn, kể cả "NoAction" (hàng trăm lượt/ngày trong nhật ký).
_cache_hanh_vi = {}
_CACHE_GIAY = 300


def ten_hanh_vi(nhan):
    nhan = str(nhan or "").strip()
    if nhan.upper() in KHONG_HANH_DONG:
        return None
    if nhan.upper() in NHAN_HANH_VI:
        return NHAN_HANH_VI[nhan.upper()]
    if "_" in nhan or nhan.isupper():
        return nhan.replace("_", " ").capitalize()
    return nhan


def get_id_by_behavior_name(base_url, behavior_name):
    import re
    import time

    ten = ten_hanh_vi(behavior_name)
    if not ten:
        return None
    khoa = ten.lower()
    co = _cache_hanh_vi.get(khoa)
    if co and time.time() - co[1] < _CACHE_GIAY:
        return co[0]
    try:
        # Khớp TRỌN tên, không phân biệt hoa thường.
        response = requests.get(f"{base_url}/behaviors",
                                params={"behavior_name": f"^{re.escape(ten)}$", "limit": 5}, timeout=5)
        if response.status_code != 200:
            return None
        data = response.json().get("data") or []
        bid = data[0]["_id"] if data else None
        if not bid:
            print(f"⚠️ Hành vi '{ten}' (nhãn {behavior_name}) chưa có trong danh sách Hành vi — bỏ qua.")
        _cache_hanh_vi[khoa] = (bid, time.time())
        return bid
    except Exception as e:
        print(f"❌ Lỗi trong hàm get_id_by_behavior_name: {str(e)}")
        return None
    
def upload_image(img, folder="capture_images"):
    _, buffer = cv2.imencode('.jpg', img)
    img_bytes = buffer.tobytes()

    folder_name = folder
    result = cloudinary.uploader.upload(
        io.BytesIO(img_bytes),
        folder=folder_name,
        resource_type='image'
    )
    return result["secure_url"]

# Lượt xuất hiện ngắn hơn ngần này giây thì KHÔNG ghi vào lịch sử.
#
# 0 giây nghĩa là start_time trùng end_time — thấy đúng MỘT khung hình rồi mất.
# Đó không phải một lượt xuất hiện, đó là một chớp nhoáng: mặt lướt qua mép khung,
# hoặc bộ bám vết vừa chốt xong thì người đã ra khỏi hình. Đo ngày 26/8/2026:
# 929 trong 2223 bản ghi (42%) có thời lượng 0 giây, đẩy những lượt thật xuống
# dưới và làm trang lịch sử gần như không đọc được.
APPEARANCE_MIN_SECONDS = float(os.environ.get("APPEARANCE_MIN_SECONDS", "1.0"))


def _do_dai_giay(start_iso, end_iso):
    """Số giây của một lượt. Trả 0 khi thiếu hoặc hỏng mốc thời gian."""
    try:
        a = datetime.fromisoformat(str(start_iso).replace("Z", "+00:00"))
        b = datetime.fromisoformat(str(end_iso).replace("Z", "+00:00"))
        return max(0.0, (b - a).total_seconds())
    except Exception:
        return 0.0


# MỘT ảnh cho MỘT người trong mỗi lượt xuất hiện.
#
# Trước là 3. Ba tấm của cùng một người, chụp cách nhau vài trăm mili giây, gần
# như giống hệt nhau — không thêm thông tin gì mà chiếm gấp ba dung lượng
# Cloudinary (giới hạn thật của hệ thống này) và làm bảng lịch sử rối mắt.
#
# Nhiều người trong cùng một đoạn video vẫn được mỗi người một ảnh: việc gom
# nhóm chạy THEO TỪNG NGƯỜI (`group_unique_actions_by_person`), nên mỗi người có
# danh sách ứng viên riêng và mỗi người ra một tấm.
MAX_FACE_CROPS = int(os.environ.get("APPEARANCE_FACE_CROPS", "1"))
# Người lạ giữ NHIỀU ảnh mặt mỗi lượt (2/10/2026): đây là nguồn dữ liệu huấn luyện
# của trang Duyệt người lạ. Mặt cắt từ chính các khung hình của đoạn video, ngay
# trên máy lúc vừa quay xong — không phải tải video từ Cloudinary về để tách.
# Mỗi tấm chỉ vài KB. Người đã nhận ra vẫn giữ MAX_FACE_CROPS tấm.
MAX_STRANGER_CROPS = int(os.environ.get("STRANGER_FACE_CROPS", "3"))

# Nới rộng khung mặt ra bao nhiêu phần trước khi cắt.
#
# Cắt sát khung do bộ dò trả về thì mất cằm, trán và tai — nhìn ảnh không đoán
# được là ai. Nới 35% cho ra ảnh chân dung dùng được.
FACE_CROP_PAD = float(os.environ.get("APPEARANCE_FACE_PAD", "0.35"))

# Mặt nhỏ hơn ngần này điểm ảnh thì cắt ra cũng không nhìn được, bỏ qua.
#
# Đã nâng 28 -> 50. Hạ xuống 28 hồi 27/8 là để chữa lỗi "không cắt được tấm nào",
# nhưng lỗi thật lúc đó nằm chỗ khác (cắt nhầm từ ảnh đã vẽ đè). Giữ 28 chỉ tổ
# cho qua những mảng mờ vài chục điểm ảnh, phóng to lên là một vệt nhoè. Đo trên
# ảnh thật đang lưu: khung mặt dùng được nhỏ nhất khoảng 66x84.
MIN_FACE_CROP_PX = int(os.environ.get("APPEARANCE_FACE_MIN_PX", "50"))

# Bộ dò phải chắc chắn tới mức nào thì mới tin đó là khuôn mặt.
#
# Ngưỡng để VẼ lên màn hình là 0.5 — thấp có chủ ý, thà khoanh nhầm còn hơn bỏ
# sót người. Nhưng ảnh LƯU VÀO LỊCH SỬ thì ngược lại: một tấm rác nằm lại vĩnh
# viễn và không ai đi dọn. Đã gặp thật ngày 9/9/2026 — một hộp đèn trên tường bị
# nhận là mặt và lưu vào hồ sơ "Stranger 1" lẫn "Stranger 3".
MIN_DET_SCORE = float(os.environ.get("APPEARANCE_FACE_MIN_DET", "0.70"))

# Khung mặt phải cách mép khung hình ít nhất ngần này (theo tỉ lệ cạnh khung mặt).
#
# Mặt chạm mép nghĩa là người đứng nửa trong nửa ngoài, hoặc quá sát camera. Cắt
# ra được một mảnh cằm và cổ, không nhận ra ai. Đã gặp thật: "Stranger 4" ngày
# 9/9/2026 lưu hai tấm đều chỉ có cằm với trần nhà.
BIEN_AN_TOAN = float(os.environ.get("APPEARANCE_FACE_EDGE", "0.06"))


def _do_net(img):
    """Độ nét theo phương sai Laplacian. Số càng lớn càng rõ."""
    try:
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        return float(cv2.Laplacian(gray, cv2.CV_64F).var())
    except Exception:
        return 0.0


# Dò lại khuôn mặt trên chính tấm ảnh đã cắt, trước khi tải lên.
#
# Ba phép kiểm hình học ở `mat_day_du` chỉ hỏi được "cái khung này có DẠNG một
# khuôn mặt không". Phép này hỏi thẳng "đây có PHẢI khuôn mặt không" — chạy lại
# bộ dò ở một cỡ ảnh khác hẳn lần đầu. Vật thể bị nhận nhầm thường chỉ trúng ở
# đúng một cỡ; khuôn mặt thật thì cỡ nào cũng ra (đo trên 12 ảnh thật: 12/12 dò
# lại được, 6ms mỗi tấm).
#
# Đặt APPEARANCE_FACE_VERIFY=false để tắt nếu CPU căng.
XAC_MINH_LAI = os.environ.get("APPEARANCE_FACE_VERIFY", "true").lower() != "false"

# Khuôn mặt dò lại được phải chiếm ít nhất ngần này diện tích ảnh cắt.
#
# Ảnh cắt = khung mặt nới 35% mỗi bên, nên khuôn mặt chiếm khoảng 1/1.7² ≈ 35%.
# Đòi 20% là rộng rãi, nhưng đủ để loại trường hợp bộ dò tìm thấy một "khuôn mặt"
# tí xíu nào đó trong phần nền của một tấm ảnh vốn không phải mặt.
TY_LE_MAT_TOI_THIEU = float(os.environ.get("APPEARANCE_FACE_VERIFY_AREA", "0.20"))


def _dung_la_mat(crop):
    """Dò lại trên ảnh đã cắt. Lỗi thì cho QUA, không chặn.

    Cố ý fail-open: đây là lớp lọc thêm, không phải lớp bắt buộc. Bộ dò không nạp
    được (thiếu model, hết bộ nhớ) mà lại chặn hết ảnh thì cả tính năng lưu lịch
    sử im lặng ngừng hoạt động — đúng kiểu hỏng đã mất nhiều ngày mới tìm ra.
    """
    if not XAC_MINH_LAI or crop is None:
        return True
    try:
        from ..multi_task import face_engine
        dets = face_engine.get_engine().detect(crop)
    except Exception as e:
        print(f"⚠️ Không dò lại được khuôn mặt để xác minh: {e}")
        return True

    h, w = crop.shape[:2]
    for box, kps, _sc in dets or []:
        dien_tich = (box[2] - box[0]) * (box[3] - box[1])
        if dien_tich < TY_LE_MAT_TOI_THIEU * w * h:
            continue
        # Kiểm HÌNH HỌC luôn ở đây, không chỉ "có dò ra cái gì đó không".
        #
        # Bỏ sót bước này là lý do đợt dọn dữ liệu cũ ngày 9/9/2026 giữ lại hai
        # ảnh gáy: bộ dò vẫn khoanh đúng cái đầu nên phép "dò lại có ra mặt
        # không" trả về đạt, trong khi nhìn vào ảnh không thấy mặt ai.
        if kps is None or len(kps) < 5:
            continue
        dat, _vi_sao = _hinh_hoc_dat(box, [(float(p[0]), float(p[1])) for p in kps[:5]])
        if dat:
            return True
    return False


def _diem_chan_dung(crop, f):
    """Chấm điểm một ứng viên. Càng cao càng đáng làm tấm ảnh đại diện.

    Ba yếu tố, vì chỉ giữ ĐÚNG MỘT tấm nên chọn sai là hỏng cả bản ghi:

      · độ nét — tấm nhoè thì không nhận ra ai;
      · độ chính diện — đo bằng mũi lệch bao nhiêu so với điểm giữa hai mắt.
        Ảnh nghiêng nhìn ra ít thông tin hơn hẳn ảnh chính diện, mà bộ dò thì
        bắt được cả hai như nhau;
      · kích thước — mặt to hơn nghĩa là gần camera hơn, chi tiết rõ hơn. Lấy
        căn bậc hai để nó chỉ phá thế hoà, không lấn át hai yếu tố trên.
    """
    diem = _do_net(crop)

    kps = f.get("kps")
    if kps is not None and len(kps) >= 3:
        (lex, ley), (rex, rey), (nx, ny) = [(float(p[0]), float(p[1])) for p in kps[:3]]
        khoang_mat = ((rex - lex) ** 2 + (rey - ley) ** 2) ** 0.5
        if khoang_mat > 1:
            lech = abs(nx - (lex + rex) / 2.0) / khoang_mat
            # lệch 0 là chính diện, quanh 0.5 là nghiêng hẳn.
            diem *= max(0.25, 1.0 - lech)

    return diem * (crop.shape[0] * crop.shape[1]) ** 0.25


# Hai mắt phải cách nhau ít nhất ngần này so với bề ngang khung mặt.
#
# ĐO TỪ DỮ LIỆU THẬT ngày 9/9/2026, trên đúng những ảnh đang nằm trong lịch sử:
#
#     7 khuôn mặt nhìn được : 0.40 - 0.51
#     2 ảnh gáy / nghiêng hẳn: 0.08 và 0.10
#
# Khoảng trống giữa hai nhóm rộng gấp bốn lần, nên 0.25 nằm giữa và không chạm
# vào nhóm nào. Ngưỡng cũ là 0.15 — chỉ cách ảnh gáy 0.05, quá sát mép vực.
TACH_MAT_TOI_THIEU = float(os.environ.get("APPEARANCE_FACE_EYE_SEP", "0.25"))

# Mũi được phép lệch bao nhiêu so với điểm giữa hai mắt (tính theo khoảng cách
# hai mắt). Đây chính là thước đo ĐỘ NGHIÊNG của mặt.
#
# Cùng phép đo ngày 9/9/2026:
#     7 khuôn mặt nhìn được : 0.00 - 0.42
#     2 ảnh gáy / nghiêng hẳn: 1.64 và 2.31
LECH_MUI_TOI_DA = float(os.environ.get("APPEARANCE_FACE_YAW", "0.80"))


def _hinh_hoc_dat(box, diem):
    """5 điểm mốc có xếp thành một khuôn mặt NHÌN ĐƯỢC không.

    Tách riêng để dùng được cho cả hai nguồn điểm mốc: điểm mốc gốc từ khung hình
    camera, và điểm mốc dò lại trên ảnh đã cắt (dùng khi soát dữ liệu cũ, lúc đó
    khung hình gốc đã mất).

    Phép này bắt thứ mà mọi phép khác đều bỏ lọt: ẢNH GÁY VÀ ẢNH NGHIÊNG HẲN. Bộ
    dò vẫn khoanh đúng cái đầu và vẫn trả về 5 điểm mốc, tấm ảnh vẫn nét, vẫn nằm
    gọn trong khung hình — nhưng nhìn vào không thấy mặt ai. Khi mặt quay đi, hai
    mắt chồng lên nhau và mũi dạt hẳn sang một bên; đó là hai con số dưới đây.
    """
    bw = float(box[2]) - float(box[0])
    (lex, ley), (rex, rey), (nx, ny), (_lmx, lmy), (_rmx, rmy) = diem

    tach_mat = ((rex - lex) ** 2 + (rey - ley) ** 2) ** 0.5
    if bw <= 0 or tach_mat < bw * TACH_MAT_TOI_THIEU:
        return False, f"hai mắt quá gần nhau ({tach_mat / max(bw, 1):.2f}) — ảnh gáy hoặc nghiêng hẳn"

    lech_mui = abs(nx - (lex + rex) / 2.0) / tach_mat
    if lech_mui > LECH_MUI_TOI_DA:
        return False, f"mặt quay đi quá nhiều (lệch mũi {lech_mui:.2f})"

    mat_y = (ley + rey) / 2.0
    mieng_y = (lmy + rmy) / 2.0
    if not (mat_y < ny < mieng_y):
        return False, "mắt/mũi/miệng không xếp đúng thứ tự"

    return True, ""


def mat_day_du(image, face_box, kps, det_score):
    """Khuôn mặt này có THẬT và có ĐẦY ĐỦ không. Trả về (đạt, lý do).

    Bốn phép kiểm, mỗi phép chặn một loại rác đã gặp trên dữ liệu thật:

      1. Điểm tin cậy của bộ dò. Chặn vật thể bị nhận nhầm — hộp đèn trên tường.
      2. Khung mặt phải nằm gọn trong khung hình, cách mép một khoảng. Chặn ảnh
         cụt: người quá sát camera nên trán và mắt nằm ngoài khung, cắt ra chỉ
         còn cằm.
      3. Cả 5 điểm mốc phải nằm trong khung hình VÀ trong khung mặt. Đây là phép
         chặt nhất cho "đầy đủ": thiếu mắt là hỏng ngay, dù khung mặt vẫn nằm
         trong ảnh.
      4. Hình học phải giống mặt người: hai mắt nằm trên miệng, mũi nằm giữa, hai
         mắt cách nhau một khoảng hợp lý so với bề ngang khung. Một khung chữ
         nhật trên tường có thể vượt được ba phép trên, nhưng 5 điểm mốc bịa ra
         từ nó thì không xếp thành hình cái mặt.

    Không dùng `score` (điểm nhận diện) ở đây: với người lạ nó luôn gần 0, mà
    người lạ mới là phần lớn dữ liệu.
    """
    if image is None or face_box is None:
        return False, "thiếu ảnh hoặc khung"

    h, w = image.shape[:2]
    x1, y1, x2, y2 = [float(v) for v in face_box[:4]]
    bw, bh = x2 - x1, y2 - y1

    if bw < MIN_FACE_CROP_PX or bh < MIN_FACE_CROP_PX:
        return False, f"quá nhỏ ({int(bw)}x{int(bh)})"

    if float(det_score or 0.0) < MIN_DET_SCORE:
        return False, f"bộ dò không chắc ({float(det_score or 0):.2f})"

    le_x, le_y = bw * BIEN_AN_TOAN, bh * BIEN_AN_TOAN
    if x1 < le_x or y1 < le_y or x2 > w - le_x or y2 > h - le_y:
        return False, "khung mặt chạm mép khung hình (mặt bị cắt cụt)"

    if kps is None or len(kps) < 5:
        return False, "không có điểm mốc"

    diem = [(float(p[0]), float(p[1])) for p in kps[:5]]
    for px, py in diem:
        if not (0 <= px < w and 0 <= py < h):
            return False, "điểm mốc nằm ngoài khung hình"
        # Nới rộng khung một chút khi kiểm: bộ dò đôi khi đặt khoé miệng hơi lấn
        # ra ngoài khung với mặt nghiêng, đó là mặt thật chứ không phải rác.
        if not (x1 - bw * 0.15 <= px <= x2 + bw * 0.15 and
                y1 - bh * 0.15 <= py <= y2 + bh * 0.15):
            return False, "điểm mốc lệch khỏi khung mặt"

    return _hinh_hoc_dat(face_box, diem)


def cat_khuon_mat(image, face_box):
    """Cắt khuôn mặt kèm lề. Trả về None nếu khung không dùng được."""
    if image is None or face_box is None:
        return None
    try:
        h, w = image.shape[:2]
        x1, y1, x2, y2 = [int(v) for v in face_box[:4]]
        bw, bh = x2 - x1, y2 - y1
        if bw < MIN_FACE_CROP_PX or bh < MIN_FACE_CROP_PX:
            return None
        px, py = int(bw * FACE_CROP_PAD), int(bh * FACE_CROP_PAD)
        # Kẹp vào trong khung hình: khung mặt sát mép mà cộng thêm lề là ra toạ độ
        # âm, cắt kiểu đó trả về mảng rỗng chứ không báo lỗi.
        x1, y1 = max(0, x1 - px), max(0, y1 - py)
        x2, y2 = min(w, x2 + px), min(h, y2 + py)
        if x2 - x1 < MIN_FACE_CROP_PX or y2 - y1 < MIN_FACE_CROP_PX:
            return None
        crop = image[y1:y2, x1:x2]
        return crop if crop.size else None
    except Exception as e:
        print(f"⚠️ Không cắt được khuôn mặt: {e}")
        return None


def upload_face_crops(faces, so_anh=None):
    """Chọn MỘT khuôn mặt tốt nhất của một người trong lượt xuất hiện, rồi tải lên.

    Hai bước tách bạch, cố ý không gộp:

      1. LỌC — `mat_day_du` vứt hết ảnh không phải mặt và ảnh mặt bị cắt cụt.
         Đây là bước đúng/sai, không thoả hiệp: thà bản ghi không có ảnh còn hơn
         có một tấm rác nằm lại vĩnh viễn trong hồ sơ.
      2. CHẤM ĐIỂM — trong số đã đạt, `face_quality.cham` chọn tấm nét nhất, chính
         diện nhất, to nhất.

    Không lấy khung đầu tiên: khung đầu thường trúng lúc người ta vừa bước vào,
    mặt nghiêng và nhoè.
    """
    so_anh = so_anh or MAX_FACE_CROPS
    ung_vien = []
    ly_do_loai = {}
    for thu_tu, f in enumerate(faces or []):
        dat, vi_sao = mat_day_du(f.get("image"), f.get("face_box"),
                                 f.get("kps"), f.get("det_score"))
        if not dat:
            ly_do_loai[vi_sao] = ly_do_loai.get(vi_sao, 0) + 1
            continue
        crop = cat_khuon_mat(f.get("image"), f.get("face_box"))
        if crop is None:
            ly_do_loai["cắt ra rỗng"] = ly_do_loai.get("cắt ra rỗng", 0) + 1
            continue
        # Chấm trên ĐÚNG VÙNG MẶT của khung gốc (face_quality.cham): nét, hướng
        # nhoè, độ nghiêng, cỡ, độ tin. Laplacian thô trên ảnh đã nới lề bị dải
        # đèn trần và mép áo kéo lên, nên trước đây ảnh nhoè vẫn được chọn.
        try:
            cl = face_quality.cham(f.get("image"), f.get("face_box"), f.get("kps"), f.get("det_score"))
        except Exception:
            cl = {"q": 0.0, "nhoe": False}
        ung_vien.append((cl["q"], crop, thu_tu, cl["nhoe"]))

    # Xác minh SAU khi đã chấm điểm, và chỉ xác minh cho tới khi đủ số ảnh cần
    # giữ. Dò lại tốn ~6ms mỗi tấm; một lượt xuất hiện dài có hàng chục ứng viên
    # mà chỉ giữ một, nên xác minh hết là phí gần như toàn bộ.
    # Ảnh NHOÈ HẲN chỉ dùng khi cả lượt không còn tấm nào khác (người lạ không có
    # ảnh nào thì cả bản ghi bị bỏ — thà một tấm mờ còn hơn mất lượt).
    ro = [uv for uv in ung_vien if not uv[3]]
    if ro:
        if len(ro) < len(ung_vien):
            ly_do_loai["nhoè/rung"] = len(ung_vien) - len(ro)
        ung_vien = ro
    ung_vien.sort(key=lambda x: x[0], reverse=True)
    if so_anh > 1 and len(ung_vien) > so_anh:
        # Lấy nhiều tấm thì phải KHÁC NHAU, nhưng vẫn theo CHẤT LƯỢNG: lấy lần
        # lượt tấm điểm cao nhất, bỏ tấm nằm quá gần (theo thời gian) một tấm đã
        # lấy — năm tấm điểm cao nhất thường là năm khung liền nhau lúc người ta
        # đứng yên. Trước đây chia đều lượt thành so_anh khúc, khúc nào cũng phải
        # góp một tấm, nên khúc toàn khung nhoè vẫn góp một tấm nhoè.
        n = max(len(faces), 1)
        cach = max(1, n // (so_anh * 2))
        dau = []
        for uv in ung_vien:
            if all(abs(uv[2] - d[2]) >= cach for d in dau):
                dau.append(uv)
        da_lay = {id(x) for x in dau}   # so theo id: phần tử có mảng numpy, so == sẽ lỗi
        ung_vien = dau + [uv for uv in ung_vien if id(uv) not in da_lay]
    da_xac_minh = []
    for diem, crop, _tt, _nhoe in ung_vien:
        if len(da_xac_minh) >= so_anh:
            break
        if _dung_la_mat(crop):
            da_xac_minh.append((diem, crop))
        else:
            ly_do_loai["dò lại không ra mặt"] = ly_do_loai.get("dò lại không ra mặt", 0) + 1
    ung_vien = da_xac_minh   # tấm tốt nhất đứng đầu — làm ảnh đại diện

    if faces and not ung_vien:
        chi_tiet = ", ".join(f"{v}x {k}" for k, v in sorted(ly_do_loai.items(),
                                                            key=lambda x: -x[1]))
        print(f"⚠️ {len(faces)} khuôn mặt nhưng không giữ được tấm nào — {chi_tiet}")
    urls = []
    for _diem, crop in ung_vien[:so_anh]:
        try:
            urls.append(upload_image(crop, folder="face_crops"))
        except Exception as e:
            # Một ảnh hỏng không được làm hỏng cả lượt lưu lịch sử.
            print(f"⚠️ Không tải được ảnh mặt đã cắt: {e}")
    return urls


# Tiền tố nhãn của người CHƯA nhận ra. Lấy thẳng từ biến môi trường mà sổ tay
# người lạ dùng, để đổi nhãn ở một chỗ là cả hai bên cùng đổi.
_TIEN_TO_NGUOI_LA = (
    str(os.environ.get("STRANGER_LABEL", "Stranger {n}")).split("{")[0].strip().lower(),
    "guest", "unknown",
)


def _chua_nhan_ra(ten):
    t = str(ten or "").strip().lower()
    return (not t) or any(t.startswith(p) for p in _TIEN_TO_NGUOI_LA if p)


def dang_luu_duoc(grouped_result):
    """Đoạn video này có gì đáng lưu không. Chạy TRƯỚC khi tải lên Cloudinary.

    Đáng lưu khi có ít nhất một trong hai:
      · một người ĐÃ NHẬN RA — bản ghi có giá trị dù ảnh hỏng;
      · một khuôn mặt ĐẦY ĐỦ — có thứ để nhìn, dù không biết là ai.

    Không có cả hai thì cả đoạn video lẫn bản ghi đều là rác. Đây là chỗ chặn
    RẺ NHẤT: kiểm bằng CPU trên dữ liệu đã có sẵn trong bộ nhớ, trước khi tốn
    một byte băng thông nào. Chặn muộn hơn thì video đã nằm trên Cloudinary rồi,
    và xoá trên Cloudinary là vĩnh viễn.

    Chuyển động vẫn mở đoạn quay như cũ — con vật hay xe cộ không có khuôn mặt
    người, và đó là cảnh quay có ích. Phép này chỉ xét nhánh "có người".
    """
    for ten, records in (grouped_result or {}).items():
        if not _chua_nhan_ra(ten):
            return True
        for record in records:
            for f in record.get("faces") or []:
                dat, _vi_sao = mat_day_du(f.get("image"), f.get("face_box"),
                                          f.get("kps"), f.get("det_score"))
                if dat:
                    return True
    return False


def transform_data(raw_data, video_id, base_url):
    results = []
    person_list = []
    seen = set()

    # Nhãn người lạ có thể đã bị GỘP vào nhãn khác, hoặc CHUYỂN sang người quen vừa
    # ghi danh, trong lúc đoạn video (5 phút) còn chờ tải lên. Ghi theo nhãn hiện
    # hành, không thì bản ghi mới lại tách ra thành một dòng riêng.
    #
    # Rồi NHẬN DIỆN LẠI từng lượt bị chốt là người lạ bằng MỌI khuôn mặt của lượt
    # đó (2/10/2026): camera chốt "người lạ" từ vài khung đầu, có khi xa/mờ/nghiêng,
    # trong khi cả lượt còn hàng chục khung rõ. Ví dụ người dùng chỉ ra: 29/9 "Người
    # lạ 13" thật ra là Nguyen Van Trung. Làm ở đây, trên máy, trước khi tải lên —
    # không tốn lượt đọc lại video từ Cloudinary.
    theo_ten = defaultdict(list)
    for ten_goc, recs in raw_data.items():
        ten = stranger_registry.giai_nhan(ten_goc)
        for rec in recs:
            ten_luot = ten
            if _chua_nhan_ra(ten):
                qd = video_audit.nhan_dien_luot(rec.get("faces"))
                if qd:
                    print(f"🔁 Lượt {ten} ({rec.get('start_time')}) thật ra là {qd['name']} "
                          f"— {qd['votes']}/{qd['faces']} khuôn mặt, điểm {qd['score']}")
                    ten_luot = qd["name"]
            theo_ten[ten_luot].append(rec)

    for person_name, records in theo_ten.items():
        person_id, person_code = query_person_by_name(base_url, person_name)

        # Không có cả bản ghi giữ chỗ thì bỏ qua: person_appearance bắt buộc phải
        # có person_id, gửi lên None chỉ tổ làm hỏng cả lượt upload.
        if not person_id:
            continue


        # Ảnh chụp và bản ghi phải nằm TRONG vòng lặp theo từng lượt xuất hiện.
        # Trước đây hai đoạn này nằm ngoài, nên chỉ lưu được lượt cuối cùng và
        # dùng biến `record` rò ra từ vòng lặp — `records` rỗng là NameError ngay.
        for record in records:
            # Bỏ những lượt quá ngắn để không sinh thêm rác như dữ liệu cũ.
            if _do_dai_giay(record['start_time'], record['end_time']) < APPEARANCE_MIN_SECONDS:
                continue

            # Cắt mặt TRƯỚC, rồi mới quyết định có ghi bản ghi này không.
            #
            # Không có lấy một khuôn mặt đầy đủ nào thì cũng không có ảnh nào đáng
            # lưu — kể cả ảnh toàn khung. Ảnh toàn khung là ảnh ĐÃ VẼ khung và
            # tên đè lên, nên khi không cắt được mặt thì trang lịch sử lùi về hiển
            # thị đúng tấm đó: một căn phòng, giữa phòng là một khung xanh quanh
            # thứ không phải người. Đó chính là tấm ảnh bị phàn nàn ngày 9/9/2026.
            face_urls = upload_face_crops(
                record.get('faces'),
                so_anh=MAX_STRANGER_CROPS if (person_code or "").upper() in ("UNKNOWN", "GUEST") else None,
            )

            # Không mặt VÀ không biết là ai -> bỏ hẳn bản ghi.
            #
            # Người đã nhận ra thì bản ghi vẫn có giá trị dù ảnh hỏng: nó trả lời
            # được "ai, lúc nào". Còn một "Người lạ N" không kèm khuôn mặt nào thì
            # không trả lời được gì cả — không biết là ai, cũng không có gì để
            # nhìn. Đúng thứ mà mảng tranh trên tường sinh ra.
            if not face_urls and (person_code or "").upper() in ("UNKNOWN", "GUEST"):
                continue

            behaviors = []
            for action in record['actions']:
                behavior_id = get_id_by_behavior_name(base_url, action)
                if behavior_id:
                    behaviors.append(behavior_id)

            results.append({
                "video_id": video_id,
                "person_id": person_id,
                # Đã nhận diện lại bằng toàn bộ khuôn mặt của lượt (ở trên) — bước
                # rà soát lịch sử không cần đọc lại video này từ Cloudinary.
                "video_scanned_at": datetime.now(timezone.utc).isoformat(),
                # Tên theo VẾT: tên thật nếu nhận ra, hoặc "Người lạ 1/2/..." do sổ
                # tay người lạ cấp. Hồ sơ trong CSDL vẫn trỏ về bản ghi giữ chỗ
                # "Unknown", nhưng nhãn này cho phép trang lịch sử phân biệt được
                # hai người lạ khác nhau trong cùng một khoảng thời gian.
                "display_name": person_name,
                # Ảnh toàn khung chỉ đi kèm khi ĐÃ có ảnh mặt: nó để xem bối cảnh,
                # không phải để thay thế khuôn mặt.
                "capture_image_url": upload_image(record['image']) if face_urls else "",
                # Danh sách ảnh mặt ĐÃ CẮT của chính người này trong lượt xuất hiện đó.
                "face_image_urls": face_urls,
                "appearances": {
                    "start_time": record['start_time'],
                    "end_time": record['end_time'],
                    "behaviors": behaviors
                }
            })

            # "Người trong video" chỉ gồm người CÓ lượt được ghi. Trước đây thêm vào
            # trước khi lọc, nên lượt bị bỏ (quá ngắn, hay "người lạ" không có lấy
            # một khuôn mặt — bức tranh trên tường) vẫn để lại nhãn "Người lạ" ở
            # Danh sách video mà bấm vào không có ai (2/10/2026).
            if person_code and person_code not in seen:
                seen.add(person_code)
                person_list.append(person_code)

    return results, person_list