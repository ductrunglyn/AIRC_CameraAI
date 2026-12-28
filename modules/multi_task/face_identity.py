"""Kho khuôn mặt và việc quyết định "đây là ai".

THAY CHO SVM — VÌ SAO
---------------------
Bộ cũ dùng SVC(kernel="linear", probability=True) rồi lấy predict_proba > 0,8.
Ba chỗ hỏng:

  1. SVM BUỘC PHẢI CHỌN. Nó không có lớp "người lạ", nên ai đứng trước camera
     cũng bị gán vào một trong những người đã học. Khi ai đó rời khỏi CSDL mà
     lớp của họ còn trong model, họ thành cái bẫy hút nhãn của người khác. Đo
     ngày 17/8: 6 trong 11 lớp là người đã bị xoá, và chúng chiếm 31/55 khung
     hình kiểm tra — mỗi lần như vậy phần chào hỏi tra danh bạ không thấy tên
     nên chào thành "người lạ". Đó chính là hiện tượng "lúc đúng tên, lúc
     Unknown".

  2. XÁC SUẤT KHÔNG SO SÁNH ĐƯỢC GIỮA CÁC LẦN HUẤN LUYỆN. predict_proba của SVM
     đi qua hiệu chỉnh Platt, giá trị phụ thuộc số lớp: hai người thì hầu như
     luôn > 0,9; mười người thì tụt xuống. Ngưỡng 0,8 vì thế trôi mỗi lần thêm
     người mới.

  3. KHÔNG ĐO ĐƯỢC ĐỘ CHẮC CHẮN. Không biết người đứng thứ nhì cách người thứ
     nhất bao xa để mà ngờ vực.

Ở đây thay bằng so cosine với tâm của từng người. Vector ArcFace đã chuẩn hoá L2
nên cosine chạy trong [-1, 1] và có nghĩa tuyệt đối, không phụ thuộc số người
trong kho. Đo trên dữ liệu thật (leave-one-out, 86 ảnh, 5 người): mọi ngưỡng từ
0,35 đến 0,55 đều cho 86/86 đúng, không sai lần nào, và khoảng cách giữa người
đúng với người sát nút thấp nhất là 0,490. Nghĩa là ngưỡng nằm giữa một vùng
trống rất rộng chứ không phải con số dò được cho vừa bộ dữ liệu.
"""

import os
import threading

import numpy as np

BANK_PATH = os.path.join(
    os.path.dirname(__file__), "FaceRecognitionAIRC", "Models", "face_bank_arc.npz")

# Cosine tối thiểu để nhận là người quen. Xem phần đo ở đầu file: vùng an toàn
# rộng từ 0,35 đến 0,55 nên 0,40 nằm giữa, chừa chỗ cho ảnh camera thật (nghiêng
# mặt, thiếu sáng) vốn khó hơn ảnh ghi danh.
MATCH_THRESHOLD = float(os.environ.get("FACE_MATCH_THRESHOLD", "0.40"))

# Người đứng đầu phải hơn người thứ nhì ít nhất chừng này. Hai người quá sát nhau
# thì thà nói không biết còn hơn gọi nhầm tên.
MATCH_MARGIN = float(os.environ.get("FACE_MATCH_MARGIN", "0.08"))

# Số ảnh tối thiểu để nhận một người vào kho.
MIN_SAMPLES = int(os.environ.get("FACE_MIN_IMAGES", "5"))


class IdentityStore:
    """Đọc kho đặc trưng, dựng tâm mỗi người, và trả lời "vector này là ai"."""

    def __init__(self, path=BANK_PATH):
        self.path = path
        self._lock = threading.RLock()
        self.names = []
        self.centroids = np.empty((0, 512), dtype=np.float32)
        self.samples = {}          # tên -> ma trận đặc trưng
        self.counts = {}
        self.loaded_at = None
        self.load()

    # -- đọc / ghi ----------------------------------------------------------

    def load(self):
        with self._lock:
            if not os.path.exists(self.path):
                self.names, self.samples, self.counts = [], {}, {}
                self.centroids = np.empty((0, 512), dtype=np.float32)
                return self

            data = np.load(self.path, allow_pickle=True)
            emb = data["embeddings"].astype(np.float32)
            lab = data["labels"].astype(str)
            emb = emb / (np.linalg.norm(emb, axis=1, keepdims=True) + 1e-10)

            names, cents, samples, counts = [], [], {}, {}
            for name in sorted(set(lab.tolist())):
                v = emb[lab == name]
                if len(v) < MIN_SAMPLES:
                    print(f"⚠️ Bỏ qua {name}: chỉ có {len(v)} ảnh, cần ít nhất {MIN_SAMPLES}")
                    continue
                c = v.mean(axis=0)
                names.append(name)
                cents.append(c / (np.linalg.norm(c) + 1e-10))
                samples[name] = v
                counts[name] = len(v)

            self.names = names
            self.centroids = np.stack(cents) if cents else np.empty((0, 512), np.float32)
            self.samples = samples
            self.counts = counts
            self.loaded_at = os.path.getmtime(self.path)
            return self

    def summary(self):
        with self._lock:
            return {
                "people": [{"name": n, "samples": self.counts[n]} for n in self.names],
                "total_people": len(self.names),
                "total_samples": int(sum(self.counts.values())),
                "bank_path": self.path,
                "threshold": MATCH_THRESHOLD,
                "margin": MATCH_MARGIN,
            }

    # -- tra cứu ------------------------------------------------------------

    def match(self, embedding):
        """Trả về (tên, điểm, cách_biệt). Không ai đủ gần thì tên = None.

        `cách_biệt` là khoảng cách giữa người đứng nhất và người đứng nhì — dùng
        để biết kết quả có mập mờ không.
        """
        with self._lock:
            if not self.names:
                return None, 0.0, 0.0
            v = np.asarray(embedding, dtype=np.float32)
            v = v / (np.linalg.norm(v) + 1e-10)
            scores = self.centroids @ v

            order = np.argsort(scores)[::-1]
            best = int(order[0])
            top = float(scores[best])
            second = float(scores[order[1]]) if len(order) > 1 else -1.0
            gap = top - second

            if top < MATCH_THRESHOLD or gap < MATCH_MARGIN:
                return None, top, gap
            return self.names[best], top, gap

    def match_batch(self, embeddings):
        return [self.match(e) for e in np.atleast_2d(embeddings)]


_store = None
_store_lock = threading.Lock()


def get_store():
    global _store
    if _store is None:
        with _store_lock:
            if _store is None:
                _store = IdentityStore()
                s = _store.summary()
                print(f"✅ Kho khuôn mặt: {s['total_people']} người, "
                      f"{s['total_samples']} ảnh, ngưỡng {MATCH_THRESHOLD}")
    return _store


def reload_store():
    """Nạp lại kho sau khi ghi danh thêm người, không cần khởi động lại."""
    return get_store().load().summary()
