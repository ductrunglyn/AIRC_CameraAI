"""Bám theo từng khuôn mặt qua các khung hình và chốt danh tính bằng bỏ phiếu.

VẤN ĐỀ PHẢI GIẢI
----------------
Trước đây mỗi khung hình là một lần quyết định độc lập: nhận diện xong, in tên,
xong, quên. Ba hậu quả người dùng nhìn thấy trực tiếp:

  · Tên nhấp nháy. Cùng một người đứng yên, khung này ra đúng tên, khung sau ra
    "Unknown", khung sau nữa lại đúng. Một khung hình mờ hay hơi nghiêng mặt là
    đủ lật kết quả.

  · Chào loạn. Phần chào hỏi chỉ biết "khung hình này thấy tên X", nên phải tự
    chống dội bằng đếm lần và hẹn giờ. Khi tên nhấp nháy giữa nhiều người thì
    mỗi tên lại là một mốc hẹn giờ riêng, thành ra chào liên tiếp mấy câu.

  · Tốn máy. Mỗi khuôn mặt trong mỗi khung hình đều phải tính lại đặc trưng, dù
    người đó đứng yên suốt hai phút.

CÁCH LÀM Ở ĐÂY
--------------
Gán cho mỗi khuôn mặt một mã bám theo (ghép khung giữa hai khung hình liên tiếp
bằng IoU). Danh tính thuộc về CÁI MÃ ĐÓ chứ không thuộc về khung hình:

  · Vài khung đầu chỉ thu thập phiếu, chưa kết luận, hiển thị "Đang nhận diện".
  · Đủ phiếu cho một tên -> CHỐT. Từ lúc này tên không đổi nữa dù có khung xấu.
  · Đủ phiếu "không quen" -> chốt là người lạ.
  · Đã chốt rồi thì chỉ kiểm lại thưa thớt, không tính đặc trưng mỗi khung nữa.

Chào hỏi trở thành "mỗi mã bám theo chào một lần" — đúng nghĩa "mỗi người vào
phòng thì chào một câu", thay vì suy đoán từ chuỗi tên rời rạc.
"""

import os
import time

# Ghép khung giữa hai khung hình: chồng nhau bao nhiêu thì coi là một người.
# Người đi bộ ngang camera ở 10 fps dịch chuyển vừa phải nên 0,3 là đủ rộng.
IOU_MATCH = float(os.environ.get("TRACK_IOU", "0.3"))

# Nối theo KHOẢNG CÁCH TÂM khi IoU không đủ (10/11/2026). Camera chạy ~6–7 khung/
# giây; người đi thẳng về phía camera thì khung mặt vừa dịch vừa to ra, IoU giữa hai
# khung liền nhau rơi về 0. Phát lại video thật lúc 09:36 ngày 10/11: Vu Thi Lieu có 6
# khung liên tiếp đều khớp 0,53–0,58, nhưng mỗi khung thành MỘT vết mới chỉ có 1
# phiếu — không vết nào đủ 3 phiếu để chốt. Nay: dự đoán vị trí theo vận tốc vết,
# nối nếu tâm cách vị trí dự đoán ≤ TRACK_MAX_DIST × bề rộng mặt và cỡ mặt không
# đổi quá TRACK_SIZE_RATIO lần. Cặp chồng nhau (IoU) vẫn luôn được ưu tiên trước.
DIST_MATCH = float(os.environ.get("TRACK_MAX_DIST", "1.0"))
SIZE_RATIO = float(os.environ.get("TRACK_SIZE_RATIO", "1.7"))

# Mất dấu bao nhiêu khung hình thì xoá mã bám theo. Ở ~10 fps, 15 khung ≈ 1,5 giây
# — đủ để người quay lưng hay bị che thoáng qua mà không bị tính thành người mới.
MAX_MISSES = int(os.environ.get("TRACK_MAX_MISSES", "15"))

# Bao nhiêu khung hình mới tính lại đặc trưng cho một mã CHƯA chốt.
#
# Để 1 (tính mỗi khung) cho tới khi chốt được danh tính. Trước đây để 2, cộng với
# MIN_VOTES=3 thì phải mất 6 khung hình mới biết đó là ai — ở ~5 fps là 1,2 giây,
# đủ để người đi ngang qua đã ra khỏi khung trước khi hệ thống kịp chào. Tính mỗi
# khung rút xuống còn 3 khung ≈ 0,6 giây.
#
# Không tốn thêm bao nhiêu: ArcFace chỉ ~5 ms mỗi khuôn mặt, và mức dày này CHỈ áp
# dụng trong lúc chưa chốt — chốt xong lại thưa hẳn về RECHECK_EVERY.
EMBED_EVERY = int(os.environ.get("TRACK_EMBED_EVERY", "1"))

# Đã chốt rồi thì kiểm lại thưa hơn nhiều, phòng trường hợp hai người đi cắt qua
# nhau làm mã bám theo nhảy sang người khác.
RECHECK_EVERY = int(os.environ.get("TRACK_RECHECK_EVERY", "40"))

# Người lạ thì kiểm lại DÀY hơn nhiều (10/11/2026). Chốt "người lạ" thường xảy ra
# lúc người vừa bước vào — xa, nghiêng, nhoè; vài giây sau họ mới đối diện camera.
# Kiểm 40 khung một lần thì lượt 2 giây (Vu Thi Lieu, Người lạ 418 ngày 10/11) không
# được kiểm lại lần nào. ArcFace ~5 ms/khuôn mặt nên 5 khung một lần vẫn rẻ.
RECHECK_STRANGER_EVERY = int(os.environ.get("TRACK_RECHECK_STRANGER_EVERY", "5"))

# Số phiếu cần để chốt một cái tên, và để chốt là người lạ.
MIN_VOTES = int(os.environ.get("TRACK_MIN_VOTES", "3"))

# Khớp RẤT chắc thì một lần nhận diện được tính hai phiếu.
#
# VÌ SAO
# Giữ nguyên yêu cầu 3 phiếu là giữ nguyên độ chắc chắn — điều cần thiết, vì hạ
# xuống 2 là mở đường cho gọi nhầm tên. Nhưng ba phiếu nghĩa là phải chờ ba khung
# hình ĐẠT CHẤT LƯỢNG, mà người đang bước đi thì phần lớn khung hình bị loại vì
# mờ. Kết quả: người đi qua rồi mà trên màn hình vẫn là "Face: ...".
#
# Một khuôn mặt rõ, chính diện, khớp ở mức 0,60 trở lên (ngưỡng nhận là 0,40) thì
# đã chắc hơn hẳn ba lần khớp lẹt đẹt ở 0,42. Nên tính nó hai phiếu: người rõ mặt
# chốt sau hai khung hình, còn người khớp mập mờ vẫn phải đủ ba lần như cũ.
#
# Đặt bằng 0 để tắt, quay lại đúng cách đếm cũ.
STRONG_SCORE = float(os.environ.get("TRACK_STRONG_SCORE", "0.60"))
STRONG_WEIGHT = int(os.environ.get("TRACK_STRONG_WEIGHT", "2"))
# Chốt NGƯỜI LẠ (10/11/2026): cần MIN_UNKNOWN_VOTES khung TỐT (face_quality.cham:
# đủ to, nét, chính diện) không khớp ai. Khung xấu không khớp ai thì KHÔNG bỏ phiếu
# — trước đây chúng được tính, nên 5 khung đầu (người còn đang bước vào) đủ chốt
# người lạ. Lưới đỡ: MIN_UNKNOWN_ANY khung bất kỳ không khớp ai cũng chốt, để
# người lạ thật đứng chỗ khó nhìn vẫn được ghi lại.
MIN_UNKNOWN_VOTES = int(os.environ.get("TRACK_MIN_UNKNOWN_VOTES", "5"))
MIN_UNKNOWN_ANY = int(os.environ.get("TRACK_MIN_UNKNOWN_ANY", "8"))
# Số khung tốt nhất giữ lại để dựng VECTOR ĐẠI DIỆN của cả vết. Trước khi chốt
# người lạ, vector này được so với kho: trung bình nhiều khung rõ vững hơn hẳn
# từng khung lẻ.
TEMPLATE_TOP_K = int(os.environ.get("TRACK_TEMPLATE_TOP_K", "8"))

# Khuôn mặt nhỏ hơn chừng này thì không đủ chi tiết để nhận diện — bỏ qua thay vì
# đoán bừa. Đo theo bề rộng khung mặt tính bằng điểm ảnh.
MIN_FACE_PX = int(os.environ.get("TRACK_MIN_FACE_PX", "50"))

# Ảnh quá mờ (người đang đi nhanh) cho vector đặc trưng rác. Đo bằng phương sai
# của Laplacian trên ảnh xám: càng nhỏ càng mờ.
MIN_SHARPNESS = float(os.environ.get("TRACK_MIN_SHARPNESS", "30"))

PENDING, KNOWN, STRANGER = "pending", "known", "stranger"


def iou(a, b):
    ax1, ay1, ax2, ay2 = a
    bx1, by1, bx2, by2 = b
    ix = max(0, min(ax2, bx2) - max(ax1, bx1))
    iy = max(0, min(ay2, by2) - max(ay1, by1))
    inter = ix * iy
    if inter == 0:
        return 0.0
    union = (ax2 - ax1) * (ay2 - ay1) + (bx2 - bx1) * (by2 - by1) - inter
    return inter / union if union > 0 else 0.0


def _tam(b):
    return (b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0


def _diem_noi(box, t):
    """Điểm nối khuôn mặt `box` vào vết `t`: > 1 nếu chồng nhau (IoU), 0..1 nếu chỉ
    gần tâm, 0 nếu không nối được. Gọi SAU khi t.misses đã tăng cho khung này."""
    dx, dy = t.vel[0] * t.misses, t.vel[1] * t.misses
    du = (t.box[0] + dx, t.box[1] + dy, t.box[2] + dx, t.box[3] + dy)
    ov = max(iou(box, t.box), iou(box, du))
    if ov >= IOU_MATCH:
        return 1.0 + ov
    rt, rd = t.box[2] - t.box[0], box[2] - box[0]
    if rt <= 0 or rd <= 0 or max(rt, rd) / min(rt, rd) > SIZE_RATIO:
        return 0.0
    (ax, ay), (bx, by) = _tam(du), _tam(box)
    kc = ((ax - bx) ** 2 + (ay - by) ** 2) ** 0.5 / max(rt, rd)
    return max(0.0, 1.0 - kc / DIST_MATCH) if kc <= DIST_MATCH else 0.0


class Track:
    __slots__ = ("id", "box", "kps", "score", "hits", "misses", "votes",
                 "unknown_votes", "name", "state", "best_score", "frames_since_embed",
                 "announced", "stranger_label", "created_at", "last_seen_at",
                 "good_unknown", "mau", "vel")

    def __init__(self, track_id, box, kps, score):
        self.id = track_id
        self.box = box
        self.kps = kps
        self.score = score
        self.hits = 1
        self.misses = 0
        self.votes = {}            # tên -> [số phiếu, tổng điểm]
        self.unknown_votes = 0
        self.name = None
        self.state = PENDING
        self.best_score = 0.0
        self.frames_since_embed = 999   # tính ngay ở khung đầu tiên
        self.announced = False          # đã báo cho phần chào hỏi chưa
        # Nhãn ổn định cho người lạ, do stranger_registry cấp khi chốt là STRANGER.
        self.stranger_label = None
        self.created_at = time.time()
        self.last_seen_at = self.created_at
        self.vel = (0.0, 0.0)      # dịch chuyển tâm mỗi khung (điểm ảnh)
        self.good_unknown = 0      # phiếu "không quen" từ khung TỐT
        self.mau = []              # [(điểm chất lượng, vector)] — TEMPLATE_TOP_K khung tốt nhất

    # -- bỏ phiếu -----------------------------------------------------------

    def vote(self, name, score, quality=None, emb=None, store=None):
        """Ghi nhận một lần nhận diện. name=None nghĩa là không khớp ai.

        quality: kết quả face_quality.cham() của khung này (None = không biết,
                 coi như khung tốt — giữ cách đếm cũ cho chỗ gọi chưa truyền).
        emb:     vector đặc trưng của khung — để dựng vector đại diện.
        store:   kho khuôn mặt — để so vector đại diện trước khi chốt người lạ.
        """
        self.frames_since_embed = 0
        tot = quality is None or quality.get("tot", False)
        if emb is not None and (quality is None or not quality.get("nhoe")):
            q = 1.0 if quality is None else float(quality.get("q", 0.0))
            self.mau.append((q, emb))
            if len(self.mau) > TEMPLATE_TOP_K:
                self.mau.sort(key=lambda x: -x[0])
                del self.mau[TEMPLATE_TOP_K:]
        if name is None:
            self.unknown_votes += 1
            if tot:
                self.good_unknown += 1
        else:
            slot = self.votes.setdefault(name, [0, 0.0])
            slot[0] += STRONG_WEIGHT if (STRONG_SCORE and score >= STRONG_SCORE) else 1
            slot[1] += score
            self.best_score = max(self.best_score, score)
        self._settle(store)

    def template(self):
        """Vector đại diện của vết (trung bình có trọng số các khung tốt nhất)."""
        if not self.mau:
            return None
        from .face_quality import mau_dai_dien
        return mau_dai_dien([e for _q, e in self.mau], [q for q, _e in self.mau])

    def _khop_mau(self, store):
        """Vector đại diện khớp ai trong kho? Có thì tính như đủ phiếu chốt."""
        if store is None or len(self.mau) < 2:
            return False
        t = self.template()
        if t is None:
            return False
        name, score, _gap = store.match(t)
        if not name:
            return False
        slot = self.votes.setdefault(name, [0, 0.0])
        slot[0] = max(slot[0], MIN_VOTES)
        slot[1] += score
        self.best_score = max(self.best_score, score)
        return True

    def _settle(self, store=None):
        if self.state == STRANGER:
            # Người lạ hoá ra là người quen (vector đại diện giờ đủ khung rõ) —
            # _khop_mau dồn phiếu, đoạn dưới chốt KNOWN.
            self._khop_mau(store)
        leader, votes = self._leader()

        if self.state == KNOWN:
            # Đã chốt thì chỉ đổi khi có người khác vượt hẳn — gấp đôi số phiếu.
            # Nếu không, một hai khung hình xấu sẽ lật được kết quả đã ổn định.
            if leader and leader != self.name:
                mine = self.votes.get(self.name, [0, 0.0])[0]
                if votes >= max(MIN_VOTES, mine * 2):
                    self.name = leader
            return

        if votes >= MIN_VOTES:
            if self.state == STRANGER:
                # Sửa nhãn (người lạ hoá ra là người quen) — không phải lần chốt
                # thứ hai của cùng một vết.
                STATS["stranger_to_known"] += 1
            else:
                self._note_settled()
            self.name, self.state = leader, KNOWN
        # Chỉ chốt người lạ khi CHƯA chốt (30/11/2026). Trước đây vết đã là người
        # lạ mà nhận thêm phiếu "không quen" (kiểm lại mỗi 5 khung) thì lại vào đây
        # và được đếm thêm một lần chốt, cộng cả tuổi của vết: thống kê báo thời
        # gian chốt trung bình 17.685 giây vì một người lạ đứng trước camera hàng giờ.
        elif self.state == PENDING and not self.votes and (self.good_unknown >= MIN_UNKNOWN_VOTES
                                 or self.unknown_votes >= MIN_UNKNOWN_ANY):
            if self._khop_mau(store):
                self.name, self.state = self._leader()[0], KNOWN
            else:
                self.name, self.state = None, STRANGER
            self._note_settled()

    def _note_settled(self):
        STATS["settled"] += 1
        STATS["settle_frames_sum"] += self.hits
        STATS["settle_seconds_sum"] += time.time() - self.created_at

    def _leader(self):
        if not self.votes:
            return None, 0
        name = max(self.votes, key=lambda n: (self.votes[n][0], self.votes[n][1]))
        return name, self.votes[name][0]

    # -- hiển thị -----------------------------------------------------------

    @property
    def label(self):
        if self.state == KNOWN:
            return self.name
        if self.state == STRANGER:
            # Nhãn tạm do sổ tay người lạ cấp ("Người lạ 1", "Người lạ 2"...).
            # Không có thì lùi về "Unknown" như trước.
            return self.stranger_label or "Unknown"
        return "..."          # đang thu thập phiếu, chưa kết luận

    @property
    def settled(self):
        return self.state in (KNOWN, STRANGER)

    def needs_embedding(self):
        if not self.settled:
            return self.frames_since_embed >= EMBED_EVERY
        if self.state == STRANGER:
            return self.frames_since_embed >= RECHECK_STRANGER_EVERY
        return self.frames_since_embed >= RECHECK_EVERY


class FaceTracker:
    """Giữ danh sách mã bám theo giữa các khung hình."""

    def __init__(self):
        self.tracks = []
        self._next_id = 1

    def update(self, detections):
        """detections = [(khung, điểm mốc, độ tin cậy)] của khung hình hiện tại.

        Trả về danh sách Track CÙNG THỨ TỰ với `detections`: phần tử thứ i ứng
        với khuôn mặt thứ i. Thứ tự này là bắt buộc — chỗ gọi dùng chung chỉ số
        để lấy ảnh cắt và kết quả kiểm tra chất lượng ra. Nếu trả về theo thứ tự
        ghép (khớp trước, mới sau) thì khi trong khung có từ hai người trở lên,
        đặc trưng của người này sẽ bị gán cho người kia.
        """
        for t in self.tracks:
            t.misses += 1
            t.frames_since_embed += 1

        # Ghép tham lam: cặp chồng nhau (IoU, so với vị trí DỰ ĐOÁN theo vận tốc)
        # được nhận trước, rồi tới cặp gần tâm — xem DIST_MATCH.
        pairs = []
        for di, (box, _kps, _sc) in enumerate(detections):
            for ti, t in enumerate(self.tracks):
                diem = _diem_noi(box, t)
                if diem > 0:
                    pairs.append((diem, di, ti))
        pairs.sort(key=lambda p: p[0], reverse=True)

        result = [None] * len(detections)
        taken_t = set()
        for _ov, di, ti in pairs:
            if result[di] is not None or ti in taken_t:
                continue
            taken_t.add(ti)
            box, kps, sc = detections[di]
            t = self.tracks[ti]
            (cx0, cy0), (cx1, cy1) = _tam(t.box), _tam(box)
            buoc = max(1, t.misses)
            t.vel = ((cx1 - cx0) / buoc, (cy1 - cy0) / buoc)
            t.box, t.kps, t.score = box, kps, sc
            t.hits += 1
            t.misses = 0
            t.last_seen_at = time.time()
            result[di] = t

        for di, (box, kps, sc) in enumerate(detections):
            if result[di] is not None:
                continue
            t = Track(self._next_id, box, kps, sc)
            self._next_id += 1
            self.tracks.append(t)
            result[di] = t

        self.tracks = [t for t in self.tracks if t.misses <= MAX_MISSES]
        return result

    def active(self):
        return [t for t in self.tracks if t.misses == 0]

    def reset(self):
        self.tracks = []


# Đếm để trả lời được câu "vì sao lâu thế" bằng SỐ, thay vì đoán.
#
# Có ba lý do hoàn toàn khác nhau khiến một khuôn mặt mãi chưa ra tên, và cách
# chữa của mỗi lý do ngược nhau: (a) khung hình quá ít -> tăng fps; (b) mặt bị loại
# vì mờ hoặc nhỏ -> hạ ngưỡng chất lượng, tăng độ phân giải, hoặc chỉnh đèn;
# (c) tính đủ đặc trưng nhưng điểm khớp thấp -> vấn đề của kho khuôn mặt. Không đo
# thì rất dễ chỉnh nhầm chỗ.
STATS = {
    "faces_seen": 0,        # tổng số khuôn mặt phát hiện được
    "reject_small": 0,      # bị loại vì quá nhỏ
    "reject_blur": 0,       # bị loại vì quá mờ
    "usable": 0,            # đủ điều kiện đem đi nhận diện
    "sharp_sum": 0.0,       # để tính độ nét trung bình
    "settled": 0,           # số lần chốt được danh tính
    "settle_frames_sum": 0,  # tổng số khung hình đã dùng để chốt
    "settle_seconds_sum": 0.0,
    "stranger_to_known": 0,  # vết đã chốt người lạ, sau đó nhận ra là người quen
}


def stats_snapshot():
    st = dict(STATS)
    seen = max(st["faces_seen"], 1)
    st["reject_small_pct"] = round(100.0 * st["reject_small"] / seen, 1)
    st["reject_blur_pct"] = round(100.0 * st["reject_blur"] / seen, 1)
    st["usable_pct"] = round(100.0 * st["usable"] / seen, 1)
    st["sharp_avg"] = round(st["sharp_sum"] / seen, 1)
    n = max(st["settled"], 1)
    st["settle_frames_avg"] = round(st["settle_frames_sum"] / n, 1)
    st["settle_seconds_avg"] = round(st["settle_seconds_sum"] / n, 2)
    st["min_sharpness"] = MIN_SHARPNESS
    st["min_face_px"] = MIN_FACE_PX
    st["min_votes"] = MIN_VOTES
    st["embed_every"] = EMBED_EVERY
    return st


def stats_reset():
    for k in STATS:
        STATS[k] = 0.0 if isinstance(STATS[k], float) else 0
    return stats_snapshot()


def face_quality(img, box):
    """(đủ lớn, đủ nét). Loại sớm những khuôn mặt không thể nhận diện nổi."""
    x1, y1, x2, y2 = box
    STATS["faces_seen"] += 1
    if (x2 - x1) < MIN_FACE_PX or (y2 - y1) < MIN_FACE_PX:
        STATS["reject_small"] += 1
        return False, 0.0

    import cv2
    h, w = img.shape[:2]
    crop = img[max(0, y1):min(h, y2), max(0, x1):min(w, x2)]
    if crop.size == 0:
        STATS["reject_small"] += 1
        return False, 0.0
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    sharp = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    STATS["sharp_sum"] += sharp
    ok = sharp >= MIN_SHARPNESS
    STATS["usable" if ok else "reject_blur"] += 1
    return ok, sharp
