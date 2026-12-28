"""Sổ tay VÙNG TĨNH: những chỗ trên khung hình lúc nào cũng có "khuôn mặt" mà
không bao giờ nhúc nhích.

VÌ SAO CẦN
Bộ dò khuôn mặt không biết phân biệt mặt người với mặt IN TRÊN TƯỜNG. Trên bức
tranh tường đỏ ở phòng trưng bày có một mảng hoa văn mà SCRFD khoanh lại với
điểm 0.50-0.58, khung 57x69 điểm ảnh. Không phép kiểm hình học nào bắt được nó:
tranh vẫn nét, vẫn nằm gọn trong khung hình, vẫn ra 5 điểm mốc.

Thứ duy nhất tố cáo nó là THỜI GIAN. Đo trên video thật ngày 9/9/2026:

    video c2a76d, 05:43 sáng, phòng không một bóng người, 163 giây:
        276 lần dò ra mặt ở ĐÚNG một chỗ, kéo dài 143.7 giây, lệch tâm 0.023

    người thật (4 video khác, cùng bộ camera), cụm dài nhất đo được:
        6 lần dò / 9.0 giây / lệch tâm 0.193
        5 lần dò / 3.3 giây / lệch tâm 0.117
        2 lần dò / 10.2 giây / lệch tâm 0.111
        toàn bộ cụm người thật: lệch tâm 0.072 - 0.281

Hai nhóm cách nhau cả bậc: 143 giây so với 10 giây, lệch tâm 0.023 so với 0.072.
Người đứng yên vẫn thở, vẫn xoay đầu, và sớm muộn cũng đi khỏi khung hình. Tranh
trên tường thì không.

Bản ghi mà mảng tranh đó sinh ra: "Stranger 1", 05:43:55 -> 05:47:46 — một người
lạ đứng im 3 phút 51 giây lúc gần 6 giờ sáng, kèm 18 MB video của một căn phòng
trống.

LỌC Ở ĐÂU
Ngay sau `engine.detect`, TRƯỚC khi bộ bám vết nhìn thấy. Lọc muộn hơn thì mảng
tranh vẫn kịp: chiếm một nhãn "Người lạ N", kích hoạt lời chào, và quan trọng
nhất là bật máy quay — đúng những thứ cần chặn.

Đã ghi nhận rồi mới bỏ: sổ tay vẫn phải thấy khung đó ở mọi khung hình, nếu
không thì chỗ đã đánh dấu hết hạn rồi sống lại sau mỗi 30 phút.
"""

import json
import os
import time

# Số lần dò và khoảng thời gian tối thiểu trước khi dám kết luận "chỗ này là vật
# cố định". 90 giây nằm giữa hai nhóm đo được (143.7 và 10.2) và lệch hẳn về
# phía an toàn: thà học chậm còn hơn bịt mắt trước một người thật.
SO_LAN_TOI_THIEU = int(os.environ.get("VUNG_TINH_SO_LAN", "40"))
GIAY_TOI_THIEU = float(os.environ.get("VUNG_TINH_GIAY", "90"))

# Độ lệch chuẩn của tâm khung, chia cho bề ngang khung. 0 là đứng im tuyệt đối.
# Vật cố định đo được 0.023; cụm người thật thấp nhất 0.072. Lấy 0.05 nằm giữa.
LECH_TOI_DA = float(os.environ.get("VUNG_TINH_LECH", "0.05"))

# Hai khung coi là cùng một chỗ khi chồng nhau quá ngần này VÀ cỡ không chênh quá
# gấp đôi. Chỉ xét chồng lấn thôi thì một người đứng sát camera che kín mảng
# tranh sẽ bị gán vào đúng chỗ đã đánh dấu.
NGUONG_TRUNG = float(os.environ.get("VUNG_TINH_IOU", "0.5"))
TY_LE_CO_TOI_DA = 2.0

# Không thấy lại sau ngần này giây thì quên. Tranh bị gỡ, camera bị xoay, hay đèn
# tắt — chỗ cũ phải tự mất đi chứ không nằm lại chặn nhầm người.
QUEN_SAU = float(os.environ.get("VUNG_TINH_QUEN", "1800"))

# Chốt chặn cuối: khuôn mặt to hơn ngần này phần bề ngang khung hình thì KHÔNG
# BAO GIỜ bị bỏ, dù sổ tay nói gì. Mặt to cỡ đó là người đứng ngay trước camera.
# Đo trên dữ liệu thật: vật cố định chiếm 3.0% bề ngang, người thật 8.9-20.3%.
# 25% là ngưỡng không vật trang trí nào với tới mà người thật thì thường xuyên.
CO_TOI_DA = float(os.environ.get("VUNG_TINH_CO_TOI_DA", "0.25"))

# Số chỗ nhớ tối đa cho mỗi camera. Cảnh đông người sinh ra rất nhiều chỗ chỉ
# thấy một lần; không chặn thì danh sách phình theo thời gian chạy.
CHO_TOI_DA = int(os.environ.get("VUNG_TINH_MAX", "300"))

BAT = os.environ.get("VUNG_TINH", "true").lower() != "false"

TEP_LUU = os.environ.get(
    "VUNG_TINH_TEP",
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__)))), "state", "vung_tinh.json"),
)
# Ghi ra đĩa nhiều nhất ngần này một lần.
GIAY_GHI = 60.0
# Đọc lại lúc khởi động, nhưng bỏ những chỗ đã cũ hơn ngần này ngày.
NGAY_CON_HAN = 7.0


def _iou(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    if x2 <= x1 or y2 <= y1:
        return 0.0
    giao = (x2 - x1) * (y2 - y1)
    sa = (a[2] - a[0]) * (a[3] - a[1])
    sb = (b[2] - b[0]) * (b[3] - b[1])
    hop = sa + sb - giao
    return giao / hop if hop > 0 else 0.0


class Cho:
    """Một chỗ trên khung hình, tính bằng toạ độ tương đối 0..1.

    Dùng toạ độ tương đối chứ không dùng điểm ảnh: camera USB đổi độ phân giải
    sau mỗi lần kết nối lại (1920x1080 hay 640x480 tuỳ lúc), mà chỗ trên tường
    thì vẫn nguyên chỗ đó.
    """

    __slots__ = ("box", "so_lan", "lan_dau", "lan_cuoi",
                 "tong_x", "tong_x2", "tong_y", "tong_y2", "tong_w", "tinh")

    def __init__(self, box, luc):
        self.box = list(box)
        self.so_lan = 0
        self.lan_dau = luc
        self.lan_cuoi = luc
        self.tong_x = self.tong_x2 = 0.0
        self.tong_y = self.tong_y2 = 0.0
        self.tong_w = 0.0
        self.tinh = False
        self.them(box, luc)

    def them(self, box, luc):
        cx = (box[0] + box[2]) / 2.0
        cy = (box[1] + box[3]) / 2.0
        self.so_lan += 1
        self.lan_cuoi = luc
        self.tong_x += cx
        self.tong_x2 += cx * cx
        self.tong_y += cy
        self.tong_y2 += cy * cy
        self.tong_w += box[2] - box[0]
        # Khung đại diện trượt dần theo quan sát mới, để chỗ vẫn bám được khi ánh
        # sáng đổi làm bộ dò xê dịch khung vài điểm ảnh.
        k = 0.1
        self.box = [(1 - k) * self.box[i] + k * box[i] for i in range(4)]
        self._cham_diem()

    def _cham_diem(self):
        n = self.so_lan
        if n < SO_LAN_TOI_THIEU or (self.lan_cuoi - self.lan_dau) < GIAY_TOI_THIEU:
            self.tinh = False
            return
        bw = self.tong_w / n
        if bw <= 0:
            self.tinh = False
            return
        # Phương sai theo công thức tổng bình phương. Kẹp về 0 vì sai số dấu phẩy
        # động có thể cho ra số âm rất nhỏ khi mọi giá trị gần như bằng nhau —
        # đúng trường hợp vật đứng im, tức là đúng lúc cần nó chạy đúng nhất.
        vx = max(0.0, self.tong_x2 / n - (self.tong_x / n) ** 2)
        vy = max(0.0, self.tong_y2 / n - (self.tong_y / n) ** 2)
        self.tinh = ((vx + vy) ** 0.5) / bw <= LECH_TOI_DA

    def hop(self, box):
        if _iou(self.box, box) < NGUONG_TRUNG:
            return False
        a = self.box[2] - self.box[0]
        b = box[2] - box[0]
        if a <= 0 or b <= 0:
            return False
        ty = a / b if a > b else b / a
        return ty <= TY_LE_CO_TOI_DA

    def sang_dict(self):
        return {k: getattr(self, k) for k in self.__slots__}

    @classmethod
    def tu_dict(cls, d):
        cho = cls.__new__(cls)
        for k in cls.__slots__:
            setattr(cho, k, d[k])
        return cho


class SoTay:
    """Sổ tay vùng tĩnh của MỘT camera."""

    def __init__(self, camera_id):
        self.camera_id = str(camera_id)
        self.cho = []
        self._don_luc = 0.0

    def loc(self, detections, kich_thuoc, luc=None):
        """Ghi nhận rồi bỏ những khung rơi vào vùng tĩnh.

        `detections` là danh sách (box, kps, score) do SCRFD trả về; `kich_thuoc`
        là (rộng, cao) của khung hình. Trả về danh sách đã lọc.
        """
        if not BAT or not detections:
            return detections
        rong, cao = kich_thuoc
        if rong <= 0 or cao <= 0:
            return detections
        luc = time.time() if luc is None else luc

        giu = []
        for det in detections:
            box = det[0]
            tuong_doi = [float(box[0]) / rong, float(box[1]) / cao,
                         float(box[2]) / rong, float(box[3]) / cao]
            cho = self._tim_hoac_tao(tuong_doi, luc)
            qua_to = (tuong_doi[2] - tuong_doi[0]) >= CO_TOI_DA
            if cho.tinh and not qua_to:
                continue
            giu.append(det)

        self._don(luc)
        return giu

    def _tim_hoac_tao(self, box, luc):
        for cho in self.cho:
            if cho.hop(box):
                cho.them(box, luc)
                return cho
        cho = Cho(box, luc)
        self.cho.append(cho)
        return cho

    def _don(self, luc):
        # Chỉ dọn thưa thớt, không phải mỗi khung hình. Bản đầu so với `_ghi_luc`
        # — một biến chỉ được gán trong __init__ và không bao giờ cập nhật — nên
        # điều kiện lúc nào cũng đúng và cả danh sách bị quét lại 10 lần mỗi giây.
        if len(self.cho) <= CHO_TOI_DA and (luc - self._don_luc) < GIAY_GHI:
            return
        self._don_luc = luc
        self.cho = [c for c in self.cho if luc - c.lan_cuoi <= QUEN_SAU]
        if len(self.cho) > CHO_TOI_DA:
            # Bỏ những chỗ lâu không thấy nhất. Chỗ đã đánh dấu tĩnh được ưu tiên
            # giữ: nó là thứ đắt nhất để học lại.
            self.cho.sort(key=lambda c: (c.tinh, c.lan_cuoi), reverse=True)
            self.cho = self.cho[:CHO_TOI_DA]

    def da_danh_dau(self):
        return [c for c in self.cho if c.tinh]


_so_tay = {}
_da_doc = False


def lay_so_tay(camera_id):
    """Sổ tay của một camera. Mỗi camera một quyển, không dùng chung."""
    global _da_doc
    if not _da_doc:
        _da_doc = True
        _doc_tu_dia()
    key = str(camera_id)
    if key not in _so_tay:
        _so_tay[key] = SoTay(key)
    return _so_tay[key]


def _doc_tu_dia():
    """Đọc lại sổ tay của lần chạy trước.

    Không đọc lại thì mỗi lần khởi động là mảng tranh trên tường lại được coi là
    người trong 90 giây đầu — vừa đủ để sinh một bản ghi và một đoạn video rác.
    """
    try:
        with open(TEP_LUU) as f:
            du_lieu = json.load(f)
    except Exception:
        return
    gio = time.time()
    han = NGAY_CON_HAN * 86400
    for cam, ds in (du_lieu.get("cameras") or {}).items():
        st = SoTay(cam)
        for d in ds:
            try:
                if gio - float(d["lan_cuoi"]) > han:
                    continue
                st.cho.append(Cho.tu_dict(d))
            except Exception:
                continue
        if st.cho:
            _so_tay[cam] = st
    tong = sum(len(s.da_danh_dau()) for s in _so_tay.values())
    if tong:
        print(f"📌 Sổ tay vùng tĩnh: nhớ lại {tong} chỗ cố định từ lần chạy trước")


def ghi_ra_dia():
    """Ghi sổ tay xuống đĩa. Gọi định kỳ; hỏng thì kệ, đây là bộ nhớ phụ."""
    try:
        os.makedirs(os.path.dirname(TEP_LUU), exist_ok=True)
        tam = TEP_LUU + ".tmp"
        with open(tam, "w") as f:
            json.dump({"cameras": {cam: [c.sang_dict() for c in st.cho]
                                   for cam, st in _so_tay.items()}}, f)
        os.replace(tam, TEP_LUU)
    except Exception as e:
        print(f"⚠️ Không ghi được sổ tay vùng tĩnh: {e}")


_ghi_lan_cuoi = 0.0


def ghi_neu_den_han(bat_buoc=False):
    """Ghi xuống đĩa, nhiều nhất mỗi GIAY_GHI một lần. Gọi được ở mọi khung hình."""
    global _ghi_lan_cuoi
    gio = time.time()
    if not bat_buoc and gio - _ghi_lan_cuoi < GIAY_GHI:
        return
    _ghi_lan_cuoi = gio
    if _so_tay:
        ghi_ra_dia()


def tom_tat():
    """Dòng mô tả ngắn cho phần theo dõi."""
    return {cam: {"cho": len(st.cho), "tinh": len(st.da_danh_dau())}
            for cam, st in _so_tay.items()}
