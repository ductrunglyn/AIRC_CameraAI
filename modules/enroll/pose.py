"""Đo hướng khuôn mặt từ 5 điểm mốc của SCRFD.

VÌ SAO CÓ TỆP NÀY
Luồng ghi danh cũ đo hướng mặt bằng face-api.js CHẠY TRONG TRÌNH DUYỆT. Với ghi
danh không chạm thì không có ai ngồi trước máy tính, nên phép đo phải nằm ở máy
chủ. Không cần thêm mô hình nào: SCRFD đã trả sẵn 5 điểm mốc cho mỗi khuôn mặt
phát hiện được, đúng thứ tự [mắt trái, mắt phải, mũi, khoé miệng trái, khoé miệng
phải].

VÌ SAO KHÔNG BÊ NGUYÊN NGƯỠNG CŨ
Bản trình duyệt dùng bộ 68 điểm, trong đó có quai hàm, và tính tỉ lệ dọc theo
khoảng "mắt → cằm". SCRFD không có điểm cằm, khoảng gần nhất là "mắt → miệng" —
ngắn hơn hẳn, tức MẪU SỐ KHÁC. Cùng một cái gật đầu sẽ ra hai con số khác nhau ở
hai công thức, nên chép nguyên 0.24 / 0.62 sang đây là sai ngay từ đầu.

NGƯỠNG DƯỚI ĐÂY ĐẾN TỪ ĐÂU
- Dải CHÍNH DIỆN: đo thật, trên 19 khuôn mặt lấy từ kho ảnh ghi danh đang có.
  Tỉ lệ dọc nằm gọn trong 0.426–0.593, trung vị 0.512. Đó là cơ sở của
  V_FRONT_MIN / V_FRONT_MAX.
- Ngưỡng NGƯỚC LÊN và CÚI XUỐNG: chưa đo được. Trong 130 ảnh của kho chỉ 19 ảnh
  còn nhận ra mặt; 111 ảnh trượt gần như chắc chắn là các góc nghiêng mạnh — tức
  đúng phần dữ liệu cần để chốt hai ngưỡng này thì lại là phần bị thiếu. Hai số
  V_UP / V_DOWN vì vậy là SUY RA từ dải chính diện, chưa phải số đo.

  Muốn chốt cho chắc thì chạy hiệu chuẩn hai phút: gọi GET /enroll/calibrate rồi
  lần lượt nhìn thẳng, ngước lên, cúi xuống, quay trái, quay phải; endpoint in ra
  tỉ lệ tức thời. Lấy số thật rồi đặt lại qua biến môi trường, không phải sửa mã.
"""
import os

# --- Ngưỡng ngang: mũi lệch khỏi trục dọc giữa mặt, chia cho bề rộng khung mặt ---
# 0.20 giữ nguyên tinh thần bản trình duyệt và khớp với số đo: trên ảnh thật, các
# khuôn mặt đã quay đạt tới |0.19|.
H_TURN = float(os.environ.get("ENROLL_POSE_H_TURN", "0.20"))
H_STRAIGHT = float(os.environ.get("ENROLL_POSE_H_STRAIGHT", "0.06"))

# --- Ngưỡng dọc: mũi nằm đâu trên đoạn mắt → miệng ---
V_UP = float(os.environ.get("ENROLL_POSE_V_UP", "0.38"))
V_DOWN = float(os.environ.get("ENROLL_POSE_V_DOWN", "0.66"))
V_FRONT_MIN = float(os.environ.get("ENROLL_POSE_V_FRONT_MIN", "0.45"))
V_FRONT_MAX = float(os.environ.get("ENROLL_POSE_V_FRONT_MAX", "0.60"))

FRONT, LEFT, RIGHT, UP, DOWN = "Front", "Left", "Right", "Up", "Down"
DIRECTIONS = (FRONT, LEFT, RIGHT, UP, DOWN)

# Cần bao nhiêu góc thì coi là đủ để lưu. Bốn trên năm là 80%.
MIN_ANGLES = max(1, min(len(DIRECTIONS),
                        int(os.environ.get("ENROLL_MIN_ANGLES", "4"))))

# Nhãn đọc ra loa, khớp với DIRECTION_KEY bên FaceEnrollDialog.tsx.
DIRECTION_VI = {
    FRONT: "nhìn thẳng",
    LEFT: "quay sang trái",
    RIGHT: "quay sang phải",
    UP: "ngước lên",
    DOWN: "cúi xuống",
}


def ratios(landmarks, box):
    """Trả về (lệch ngang, tỉ lệ dọc), hoặc None nếu hình học không dùng được.

    landmarks: mảng 5x2 theo thứ tự SCRFD.
    box: (x1, y1, x2, y2) của khung mặt.
    """
    try:
        eye_l, eye_r, nose, mou_l, mou_r = landmarks[:5]
    except (TypeError, ValueError):
        return None

    x1, _y1, x2, _y2 = box
    width = float(x2 - x1)
    if width < 1.0:
        return None

    # Trục dọc giữa mặt lấy từ 4 điểm ngoài (hai mắt, hai khoé miệng). Mũi là điểm
    # nhô ra nhiều nhất nên nó rời trục này sớm nhất khi đầu quay ngang.
    center_x = (eye_l[0] + eye_r[0] + mou_l[0] + mou_r[0]) / 4.0

    eye_y = (eye_l[1] + eye_r[1]) / 2.0
    mouth_y = (mou_l[1] + mou_r[1]) / 2.0
    span = mouth_y - eye_y
    # Mặt nghiêng gần 90 độ thì mắt và miệng gần như cùng độ cao, mẫu số tiến về 0
    # và tỉ lệ dọc mất hết ý nghĩa. Bỏ qua khung đó thay vì trả ra số rác.
    if span < 1e-3 or span < 0.08 * width:
        return None

    return (nose[0] - center_x) / width, (nose[1] - eye_y) / span


def classify(landmarks, box):
    """Xếp khuôn mặt vào một trong năm hướng, hoặc None nếu không đo được.

    Thứ tự xét bám theo bản trình duyệt: quay ngang rõ rệt thì chốt luôn, vì lúc
    đó tỉ lệ dọc đã bị méo bởi phép chiếu và không còn đáng tin.
    """
    out = ratios(landmarks, box)
    if out is None:
        return None
    h, v = out

    if abs(h) > H_TURN:
        # Ảnh camera là ảnh soi gương của người đứng trước nó: mũi lệch sang trái
        # khung hình nghĩa là người đó quay sang PHẢI của chính họ.
        return RIGHT if h < 0 else LEFT
    if v < V_UP:
        return UP
    if v > V_DOWN:
        return DOWN
    if abs(h) <= H_STRAIGHT and V_FRONT_MIN <= v <= V_FRONT_MAX:
        return FRONT
    if v > V_FRONT_MAX:
        return DOWN
    if v < V_FRONT_MIN:
        return UP
    return RIGHT if h < -H_STRAIGHT else (LEFT if h > H_STRAIGHT else FRONT)


class PoseCoverage:
    """Theo dõi đã thu đủ 5 hướng chưa trong một phiên quay.

    Chỉ ghi nhận một hướng sau khi thấy nó ổn định qua vài khung liên tiếp. Một
    khung lẻ dễ rơi vào đúng ngưỡng lúc người ta đang xoay đầu ngang qua, và nếu
    tin ngay thì hệ thống báo "đủ 5 góc" trong khi người đó mới chỉ quay đầu một
    lần duy nhất.
    """

    def __init__(self, hold_frames=None):
        self.hold = int(hold_frames or os.environ.get("ENROLL_POSE_HOLD", "3"))
        self.done = set()
        self._streak_dir = None
        self._streak = 0

    def update(self, landmarks, box):
        """Nạp một khung. Trả về hướng VỪA được chốt, hoặc None."""
        direction = classify(landmarks, box)
        if direction is None:
            self._streak_dir, self._streak = None, 0
            return None

        if direction == self._streak_dir:
            self._streak += 1
        else:
            self._streak_dir, self._streak = direction, 1

        if self._streak >= self.hold and direction not in self.done:
            self.done.add(direction)
            return direction
        return None

    @property
    def current(self):
        return self._streak_dir

    @property
    def missing(self):
        return [d for d in DIRECTIONS if d not in self.done]

    @property
    def complete(self):
        return len(self.done) == len(DIRECTIONS)

    @property
    def enough(self):
        """Đủ để lưu, dù chưa lấy được hết cả năm góc.

        Góc thứ năm thường là góc khó nhất với người chưa quen: cúi xuống làm mắt
        khuất dưới mí, ngước lên làm mũi che miệng, và người đứng trước camera
        không biết mình phải nghiêng bao nhiêu là đủ. Bắt đủ cả năm nghĩa là người
        loay hoay tới hết giờ rồi phải quay lại từ đầu — mất nhiều hơn được, vì
        bốn góc đã cho ArcFace đủ độ đa dạng để nhận chắc.

        Ngưỡng để ở MIN_ANGLES chứ không viết cứng số 4, để hạ hay nâng chỉ cần
        đổi một biến môi trường.
        """
        return len(self.done) >= MIN_ANGLES

    def reset(self):
        self.done.clear()
        self._streak_dir, self._streak = None, 0
