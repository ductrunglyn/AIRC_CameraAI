"""Bộ phát hiện + nhận diện khuôn mặt thế hệ mới: SCRFD + ArcFace (ONNX).

VÌ SAO THAY BỘ CŨ
-----------------
Bộ cũ là YOLO (khung mặt) + FaceNet 20180402 + SVM. Đo trên 92 ảnh thật của 5
người đang có trong CSDL, chấm theo lối leave-one-out (mỗi ảnh bị bỏ khỏi tập
học rồi mới đem chấm):

    cách làm                                    đúng   sai tên   unknown
    FaceNet, cắt sát khung 150px  (đang chạy)     59       0        33
    FaceNet, margin 40% + 160px                   74       0        18
    ArcFace w600k_mbf (buffalo_s)                 86       0         0
    ArcFace w600k_r50 (buffalo_l)                 92       0         0

Khoảng cách giữa hai phân bố "cùng người" và "khác người", tính bằng d′:

    FaceNet như đang chạy   0,99      <- gần như chồng lên nhau
    FaceNet + margin 40%    2,19
    ArcFace mbf             6,45
    ArcFace r50             9,08

Và bản mbf còn NHANH HƠN: 4,9 ms mỗi khuôn mặt so với 20,4 ms của FaceNet, vì nó
chạy ở 112x112 thay vì 160x160 và là kiến trúc MobileFaceNet.

Hai lý do bộ cũ kém:

  1. KHÔNG CĂN CHỈNH. FaceNet được huấn luyện trên ảnh đã xoay thẳng theo hai mắt
     và có margin quanh mặt. Bộ cũ đưa thẳng khung YOLO cắt sát vào, nên mỗi lần
     người ta nghiêng đầu là vector đặc trưng lệch đi. SCRFD trả về 5 điểm mốc
     (hai mắt, mũi, hai khoé miệng) và ArcFace xoay ảnh về đúng vị trí chuẩn
     trước khi tính — đây mới là phần tạo ra khác biệt lớn nhất.

  2. SVM KHÔNG BIẾT NÓI "KHÔNG BIẾT". Bộ phân lớp buộc phải chọn một trong các
     lớp đã học, kể cả khi người trước camera chưa từng được học. Ở đây thay bằng
     so cosine với tâm của từng lớp: không ai đủ gần thì trả về Unknown thật sự.

VÌ SAO CHÉP MÃ VÀO ĐÂY THAY VÌ CÀI GÓI insightface
--------------------------------------------------
`pip install insightface` kéo theo scikit-image và nâng numpy 1.26 -> 2.4, mà
TensorFlow 2.15 (FaceNet cũ, vẫn giữ để đối chiếu) đòi numpy < 2. Cài vào là sập
cả hệ thống. Nên chỉ cài `onnxruntime` (không đụng gói nào khác) rồi chép phần
thật sự cần: giải mã đầu ra SCRFD, căn chỉnh theo điểm mốc, và chạy ArcFace.
Phép biến đổi similarity vốn lấy từ skimage được viết lại bằng Umeyama thuần
numpy ngay dưới đây.

Đã đối chiếu số học với bản gốc insightface: khung và điểm mốc lệch dưới 0,001 px,
vector đặc trưng lệch cosine dưới 1e-6.
"""

import os
import threading

import cv2
import numpy as np

# Thư mục model do insightface quy ước. Tải một lần bằng scripts/fetch_face_models.py.
MODEL_ROOT = os.path.expanduser(os.environ.get("INSIGHTFACE_ROOT", "~/.insightface/models"))

# "buffalo_s" nhanh gấp 4 lần và đã đủ chính xác; "buffalo_l" chính xác hơn chút
# nhưng tốn 53 ms mỗi khuôn mặt. Đổi bằng biến môi trường FACE_MODEL_PACK.
MODEL_PACK = os.environ.get("FACE_MODEL_PACK", "buffalo_s")

PACK_FILES = {
    "buffalo_s": {"det": "det_500m.onnx", "rec": "w600k_mbf.onnx"},
    "buffalo_l": {"det": "det_10g.onnx", "rec": "w600k_r50.onnx"},
}

# Cỡ ảnh đưa vào bộ phát hiện. 640 bắt được mặt nhỏ hơn nhưng tốn gấp đôi thời
# gian; 480 đủ cho khoảng cách trong phòng.
DET_SIZE = int(os.environ.get("FACE_DET_SIZE", "480"))
DET_THRESH = float(os.environ.get("FACE_DET_THRESH", "0.5"))
NMS_THRESH = float(os.environ.get("FACE_NMS_THRESH", "0.4"))

# Số luồng CPU. Dùng chung hạn mức với phần còn lại của AI để không cướp máy của
# giao diện web — xem modules/__init__.py.
try:
    from modules import AI_NUM_THREADS
except Exception:
    AI_NUM_THREADS = 0


# ---------------------------------------------------------------------------
# Căn chỉnh: đưa 5 điểm mốc về đúng vị trí ArcFace mong đợi
# ---------------------------------------------------------------------------

# Vị trí chuẩn của 5 điểm trên ảnh 112x112 mà ArcFace được huấn luyện cùng.
# Thứ tự: mắt trái, mắt phải, mũi, khoé miệng trái, khoé miệng phải.
ARCFACE_DST = np.array(
    [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366],
     [41.5493, 92.3655], [70.7299, 92.2041]],
    dtype=np.float32,
)


def _umeyama(src, dst):
    """Ma trận 2x3 xoay + phóng + tịnh tiến khớp src vào dst.

    Đây chính là việc skimage.transform.SimilarityTransform.estimate() làm; viết
    lại để khỏi phải cài scikit-image (kéo theo numpy 2, xung đột TensorFlow).
    Thuật toán Umeyama 1991, trường hợp 2 chiều.
    """
    src = np.asarray(src, dtype=np.float64)
    dst = np.asarray(dst, dtype=np.float64)
    n = src.shape[0]

    src_mean = src.mean(axis=0)
    dst_mean = dst.mean(axis=0)
    src_c = src - src_mean
    dst_c = dst - dst_mean

    A = dst_c.T @ src_c / n
    d = np.ones(2)
    if np.linalg.det(A) < 0:
        d[1] = -1

    U, S, Vt = np.linalg.svd(A)
    rank = np.linalg.matrix_rank(A)
    if rank == 0:
        return None
    if rank == 1:
        R = U @ np.diag(d) @ Vt if np.linalg.det(U) * np.linalg.det(Vt) > 0 else U @ np.diag([1, -1]) @ Vt
    else:
        R = U @ np.diag(d) @ Vt

    var_src = src_c.var(axis=0).sum()
    scale = 1.0 if var_src == 0 else (S @ d) / var_src

    M = np.eye(3)
    M[:2, :2] = scale * R
    M[:2, 2] = dst_mean - scale * R @ src_mean
    return M[:2, :].astype(np.float32)


def align_face(img, landmarks, size=112):
    """Cắt và xoay khuôn mặt về chuẩn ArcFace theo 5 điểm mốc."""
    M = _umeyama(np.asarray(landmarks, dtype=np.float32), ARCFACE_DST)
    if M is None:
        return None
    return cv2.warpAffine(img, M, (size, size), borderValue=0.0)


# ---------------------------------------------------------------------------
# SCRFD — phát hiện khuôn mặt kèm 5 điểm mốc
# ---------------------------------------------------------------------------

def _distance2bbox(points, distance):
    return np.stack([
        points[:, 0] - distance[:, 0],
        points[:, 1] - distance[:, 1],
        points[:, 0] + distance[:, 2],
        points[:, 1] + distance[:, 3],
    ], axis=-1)


def _distance2kps(points, distance):
    preds = []
    for i in range(0, distance.shape[1], 2):
        preds.append(points[:, i % 2] + distance[:, i])
        preds.append(points[:, i % 2 + 1] + distance[:, i + 1])
    return np.stack(preds, axis=-1)


def _nms(dets, thresh):
    x1, y1, x2, y2, scores = dets[:, 0], dets[:, 1], dets[:, 2], dets[:, 3], dets[:, 4]
    areas = (x2 - x1 + 1) * (y2 - y1 + 1)
    order = scores.argsort()[::-1]
    keep = []
    while order.size > 0:
        i = order[0]
        keep.append(i)
        xx1 = np.maximum(x1[i], x1[order[1:]])
        yy1 = np.maximum(y1[i], y1[order[1:]])
        xx2 = np.minimum(x2[i], x2[order[1:]])
        yy2 = np.minimum(y2[i], y2[order[1:]])
        w = np.maximum(0.0, xx2 - xx1 + 1)
        h = np.maximum(0.0, yy2 - yy1 + 1)
        inter = w * h
        ovr = inter / (areas[i] + areas[order[1:]] - inter)
        order = order[np.where(ovr <= thresh)[0] + 1]
    return keep


class FaceDetector:
    """SCRFD. Trả về khung mặt + 5 điểm mốc để căn chỉnh."""

    def __init__(self, model_file, session_options=None):
        import onnxruntime
        self.session = onnxruntime.InferenceSession(
            model_file, session_options, providers=["CPUExecutionProvider"])
        self.input_name = self.session.get_inputs()[0].name
        self.output_names = [o.name for o in self.session.get_outputs()]
        self._centers = {}

        # Số nhánh đầu ra quyết định cách giải mã. 9 đầu ra = 3 tầng có điểm mốc
        # (det_500m, det_10g); 6 = 3 tầng không điểm mốc.
        n = len(self.output_names)
        self.fmc = 3 if n in (6, 9) else 5
        self.strides = [8, 16, 32] if self.fmc == 3 else [8, 16, 32, 64, 128]
        self.num_anchors = 2 if self.fmc == 3 else 1
        self.use_kps = n in (9, 15)
        if not self.use_kps:
            raise ValueError(
                f"Model {os.path.basename(model_file)} không trả về điểm mốc; "
                "không căn chỉnh được khuôn mặt.")

    def _anchor_centers(self, height, width, stride):
        key = (height, width, stride)
        if key not in self._centers:
            c = np.stack(np.mgrid[:height, :width][::-1], axis=-1).astype(np.float32)
            c = (c * stride).reshape(-1, 2)
            if self.num_anchors > 1:
                c = np.stack([c] * self.num_anchors, axis=1).reshape(-1, 2)
            self._centers[key] = c
        return self._centers[key]

    def detect(self, img, det_size=None, max_num=0):
        """[(x1,y1,x2,y2), điểm mốc 5x2, độ tin cậy] theo toạ độ ảnh gốc."""
        size = det_size or DET_SIZE
        h, w = img.shape[:2]
        # Giữ nguyên tỉ lệ rồi độn nền đen: méo ảnh làm lệch điểm mốc.
        ratio = h / w
        if ratio > 1:
            new_h, new_w = size, int(size / ratio)
        else:
            new_w, new_h = size, int(size * ratio)
        scale = new_h / h
        canvas = np.zeros((size, size, 3), dtype=np.uint8)
        canvas[:new_h, :new_w] = cv2.resize(img, (new_w, new_h))

        blob = cv2.dnn.blobFromImage(canvas, 1.0 / 128.0, (size, size),
                                     (127.5, 127.5, 127.5), swapRB=True)
        outs = self.session.run(self.output_names, {self.input_name: blob})

        scores_all, boxes_all, kps_all = [], [], []
        for idx, stride in enumerate(self.strides):
            scores = outs[idx]
            bbox_preds = outs[idx + self.fmc] * stride
            kps_preds = outs[idx + self.fmc * 2] * stride
            if scores.ndim == 3:      # model có chiều lô
                scores, bbox_preds, kps_preds = scores[0], bbox_preds[0], kps_preds[0]

            centers = self._anchor_centers(size // stride, size // stride, stride)
            pos = np.where(scores >= DET_THRESH)[0]
            if pos.size == 0:
                continue
            scores_all.append(scores[pos])
            boxes_all.append(_distance2bbox(centers, bbox_preds)[pos])
            kps_all.append(_distance2kps(centers, kps_preds).reshape(-1, 5, 2)[pos])

        if not scores_all:
            return []

        scores = np.vstack(scores_all).ravel()
        boxes = np.vstack(boxes_all) / scale
        kpss = np.vstack(kps_all) / scale
        order = scores.argsort()[::-1]
        pre = np.hstack((boxes, scores.reshape(-1, 1))).astype(np.float32)[order]
        kpss = kpss[order]

        keep = _nms(pre, NMS_THRESH)
        pre, kpss = pre[keep], kpss[keep]
        if max_num > 0 and len(pre) > max_num:
            area = (pre[:, 2] - pre[:, 0]) * (pre[:, 3] - pre[:, 1])
            sel = np.argsort(area)[::-1][:max_num]
            pre, kpss = pre[sel], kpss[sel]

        out = []
        for i in range(len(pre)):
            x1, y1, x2, y2, sc = pre[i]
            out.append(((int(x1), int(y1), int(x2), int(y2)), kpss[i], float(sc)))
        return out


class FaceEmbedder:
    """ArcFace. Ảnh đã căn chỉnh 112x112 -> vector 512 chiều đã chuẩn hoá."""

    def __init__(self, model_file, session_options=None):
        import onnxruntime
        self.session = onnxruntime.InferenceSession(
            model_file, session_options, providers=["CPUExecutionProvider"])
        self.input_name = self.session.get_inputs()[0].name
        self.output_names = [o.name for o in self.session.get_outputs()]
        shape = self.session.get_inputs()[0].shape
        self.size = int(shape[2]) if not isinstance(shape[2], str) else 112

    def embed(self, aligned_faces):
        """Nhận danh sách ảnh 112x112 đã căn chỉnh, trả về ma trận (N, 512).

        Chạy cả lô một lượt: 4 khuôn mặt trong một lô rẻ hơn 4 lần gọi riêng.
        """
        if not aligned_faces:
            return np.empty((0, 512), dtype=np.float32)
        blob = cv2.dnn.blobFromImages(
            aligned_faces, 1.0 / 127.5, (self.size, self.size),
            (127.5, 127.5, 127.5), swapRB=True)
        feats = self.session.run(self.output_names, {self.input_name: blob})[0]
        # Chuẩn hoá L2 để so sánh bằng cosine chỉ còn là phép nhân vô hướng.
        return feats / (np.linalg.norm(feats, axis=1, keepdims=True) + 1e-10)


# ---------------------------------------------------------------------------
# Khởi tạo một lần, dùng chung
# ---------------------------------------------------------------------------

_engine = None
_engine_lock = threading.Lock()


class FaceEngine:
    def __init__(self, pack=MODEL_PACK):
        import onnxruntime

        files = PACK_FILES.get(pack)
        if files is None:
            raise ValueError(f"Không biết bộ model '{pack}'. Chọn: {list(PACK_FILES)}")
        folder = os.path.join(MODEL_ROOT, pack)
        det_path = os.path.join(folder, files["det"])
        rec_path = os.path.join(folder, files["rec"])
        for p in (det_path, rec_path):
            if not os.path.exists(p):
                raise FileNotFoundError(
                    f"Thiếu {p}. Chạy: python scripts/fetch_face_models.py")

        opts = onnxruntime.SessionOptions()
        opts.graph_optimization_level = onnxruntime.GraphOptimizationLevel.ORT_ENABLE_ALL
        # Model ghi sẵn hình dạng đầu ra ứng với ảnh 640x640; chạy ở 480 thì
        # onnxruntime kêu "Expected shape ... does not match actual shape" mỗi
        # khung hình. Kết quả vẫn đúng (đã đối chiếu với gói gốc: khung và điểm
        # mốc lệch 0 px), chỉ là cảnh báo — tắt để khỏi ngập nhật ký.
        opts.log_severity_level = 3
        if AI_NUM_THREADS:
            opts.intra_op_num_threads = AI_NUM_THREADS
            opts.inter_op_num_threads = max(1, AI_NUM_THREADS // 2)

        self.pack = pack
        self.detector = FaceDetector(det_path, opts)
        self.embedder = FaceEmbedder(rec_path, opts)

    def detect(self, img, det_size=None):
        return self.detector.detect(img, det_size)

    def embed_boxes(self, img, detections):
        """Căn chỉnh rồi tính đặc trưng cho một loạt khuôn mặt đã phát hiện."""
        chips = []
        kept = []
        for i, (_box, kps, _score) in enumerate(detections):
            chip = align_face(img, kps, self.embedder.size)
            if chip is not None:
                chips.append(chip)
                kept.append(i)
        if not chips:
            return kept, np.empty((0, 512), dtype=np.float32)
        return kept, self.embedder.embed(chips)

    def embed_image(self, img, det_size=None):
        """Tiện dụng cho lúc ghi danh: một ảnh -> vector của khuôn mặt lớn nhất."""
        dets = self.detect(img, det_size)
        if not dets:
            return None
        dets = [max(dets, key=lambda d: (d[0][2] - d[0][0]) * (d[0][3] - d[0][1]))]
        _kept, embs = self.embed_boxes(img, dets)
        return embs[0] if len(embs) else None


def get_engine():
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                _engine = FaceEngine()
                print(f"✅ Bộ nhận diện khuôn mặt: SCRFD + ArcFace ({_engine.pack})")
    return _engine
