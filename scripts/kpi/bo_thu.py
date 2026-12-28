"""Bộ thử CỐ ĐỊNH cho KPI 2 (precision/recall) và KPI 8 (so sánh cấu hình tối ưu).

Một bộ thử dùng chung cho cả hai KPI để mọi con số so được với nhau:

  state/bo_thu/
    manifest.json   danh sách ảnh thử: ảnh mặt cắt từ lịch sử xuất hiện thật
    anh/            bản SAO của các ảnh thử — không phụ thuộc CSDL hay Cloudinary
    kho/            bản sao ảnh huấn luyện của kho khuôn mặt (868 ảnh), để tính
                    lại kho bằng ĐÚNG mô hình đang thử (mô hình đã lượng tử hoá
                    cho ra vector khác; so với kho tính bằng mô hình gốc là sai)
    kho.json        nhãn của từng ảnh trong kho/
    nhan.json       nhãn do người xác nhận (scripts/kpi/gan-nhan.py)
    models/         các mô hình đã tối ưu (scripts/kpi/toi-uu-mo-hinh.py)

state/ nằm trong .gitignore — ảnh khuôn mặt thật KHÔNG được đẩy lên git.

Cách nhận diện một ảnh thử giống hệt lúc chấm ảnh người lạ
(modules/storage/stranger_samples.danh_gia_anh): độn viền, dò mặt, lấy mặt lớn
nhất, căn chỉnh, tính đặc trưng, so với tâm từng người trong kho bằng đúng luật
của camera (face_identity: điểm ≥ 0,40 và hơn người thứ hai ≥ 0,08).
"""
import json
import os
import sys
import time

import cv2
import numpy as np

GOC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, GOC)

THU_MUC = os.path.join(GOC, "state", "bo_thu")
MANIFEST = os.path.join(THU_MUC, "manifest.json")
NHAN = os.path.join(THU_MUC, "nhan.json")
KHO_JSON = os.path.join(THU_MUC, "kho.json")
THU_MUC_MODEL = os.path.join(THU_MUC, "models")

NGUOI_LA = "__nguoi_la__"      # không có trong kho khuôn mặt
BO_QUA = "__bo_qua__"          # không phải khuôn mặt / không xác định được — loại khỏi đánh giá

NGUONG = 0.40                  # = face_identity.MATCH_THRESHOLD
CACH_BIET = 0.08               # = face_identity.MATCH_MARGIN
MAU_TOI_THIEU = 5              # = face_identity.MIN_SAMPLES


def doc_json(p, mac_dinh=None):
    if not os.path.exists(p):
        return mac_dinh
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def ghi_json(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tam = p + ".tmp"
    with open(tam, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tam, p)


# ---------------------------------------------------------------------------
# Cấu hình mô hình
# ---------------------------------------------------------------------------

def _model_goc():
    from modules.multi_task import face_engine as fe
    thu_muc = os.path.join(fe.MODEL_ROOT, fe.MODEL_PACK)
    tep = fe.PACK_FILES[fe.MODEL_PACK]
    return os.path.join(thu_muc, tep["det"]), os.path.join(thu_muc, tep["rec"])


def cau_hinh(ten):
    """Các cấu hình đem so. det/rec = đường dẫn mô hình, det_size = cỡ ảnh dò."""
    det, rec = _model_goc()
    m = lambda f: os.path.join(THU_MUC_MODEL, f)
    bang = {
        # Đang chạy thật trên hệ thống (FACE_DET_SIZE mặc định 480).
        "goc": {"det": det, "rec": rec, "det_size": 480,
                "mo_ta": "Gốc: FP32, dò mặt 480"},
        "do320": {"det": det, "rec": rec, "det_size": 320,
                  "mo_ta": "Giảm độ phân giải dò mặt 480 → 320"},
        "int8": {"det": m("det_int8.onnx"), "rec": m("rec_int8.onnx"), "det_size": 480,
                 "mo_ta": "Lượng tử hoá INT8 (QDQ, theo kênh) cả dò và nhận diện"},
        "int8_do320": {"det": m("det_int8.onnx"), "rec": m("rec_int8.onnx"), "det_size": 320,
                       "mo_ta": "INT8 + dò mặt 320"},
        # Chỉ lượng tử hoá BỘ DÒ, giữ nhận diện FP32: đo 30/11/2026 trên iMac, lượng
        # tử hoá cả ArcFace làm recall giảm 3,1 điểm % (vượt giới hạn 2 điểm của KPI 8).
        "int8_do": {"det": m("det_int8.onnx"), "rec": rec, "det_size": 480,
                    "mo_ta": "INT8 chỉ bộ dò, nhận diện FP32"},
        "int8_do_320": {"det": m("det_int8.onnx"), "rec": rec, "det_size": 320,
                        "mo_ta": "INT8 chỉ bộ dò + dò mặt 320, nhận diện FP32"},
        # 28/12/2026: det_int8 cũ bỏ sót toàn bộ mặt trên khung camera thật (hiệu chỉnh
        # chỉ bằng ảnh cắt sẵn); det_int8_khung hiệu chỉnh lại bằng khung thật.
        "do384": {"det": det, "rec": rec, "det_size": 384,
                  "mo_ta": "Giảm độ phân giải dò mặt 480 → 384"},
        "int8k_do": {"det": m("det_int8_khung.onnx"), "rec": rec, "det_size": 480,
                     "mo_ta": "INT8 bộ dò (hiệu chỉnh khung thật), dò mặt 480, nhận diện FP32"},
        "int8k_do_384": {"det": m("det_int8_khung.onnx"), "rec": rec, "det_size": 384,
                         "mo_ta": "INT8 bộ dò (hiệu chỉnh khung thật) + dò mặt 384, nhận diện FP32"},
        "int8k_do_320": {"det": m("det_int8_khung.onnx"), "rec": rec, "det_size": 320,
                         "mo_ta": "INT8 bộ dò (hiệu chỉnh khung thật) + dò mặt 320, nhận diện FP32"},
        "fp16": {"det": m("det_fp16.onnx"), "rec": m("rec_fp16.onnx"), "det_size": 480,
                 "mo_ta": "FP16 cả dò và nhận diện"},
    }
    if ten not in bang:
        raise SystemExit(f"Không có cấu hình '{ten}'. Chọn: {', '.join(bang)}")
    return bang[ten]


class BoMay:
    """Bộ máy dò + nhận diện dựng từ một cấu hình — dùng lại lớp của hệ thống thật."""

    def __init__(self, ch, so_luong=None):
        import onnxruntime
        from modules.multi_task import face_engine as fe

        for p in (ch["det"], ch["rec"]):
            if not os.path.exists(p):
                raise SystemExit(f"Thiếu {p}. Chạy: scripts/kpi/toi-uu-mo-hinh.py")
        opts = onnxruntime.SessionOptions()
        opts.graph_optimization_level = onnxruntime.GraphOptimizationLevel.ORT_ENABLE_ALL
        opts.log_severity_level = 3
        if so_luong:
            opts.intra_op_num_threads = so_luong
            opts.inter_op_num_threads = 1
        self.det_size = ch["det_size"]
        self.detector = fe.FaceDetector(ch["det"], opts)
        self.embedder = fe.FaceEmbedder(ch["rec"], opts)
        self._align = fe.align_face

    def mot_anh(self, img):
        """Ảnh mặt đã cắt -> (vector | None, ms_dò, ms_đặc_trưng)."""
        vien = int(max(img.shape[:2]) * 0.5)
        pad = cv2.copyMakeBorder(img, vien, vien, vien, vien, cv2.BORDER_REPLICATE)
        t0 = time.perf_counter()
        dets = self.detector.detect(pad, self.det_size)
        t1 = time.perf_counter()
        if not dets:
            return None, (t1 - t0) * 1e3, 0.0
        box, kps, _ = max(dets, key=lambda d: (d[0][2] - d[0][0]) * (d[0][3] - d[0][1]))
        chip = self._align(pad, kps, self.embedder.size)
        if chip is None:
            return None, (t1 - t0) * 1e3, 0.0
        t2 = time.perf_counter()
        e = self.embedder.embed([chip])[0]
        t3 = time.perf_counter()
        return e, (t1 - t0) * 1e3, (t3 - t2) * 1e3


# ---------------------------------------------------------------------------
# Kho khuôn mặt tính lại theo cấu hình
# ---------------------------------------------------------------------------

def dung_kho(may):
    """Tính lại kho từ ảnh gốc trong state/bo_thu/kho/. Trả về (tên[], tâm[N,512])."""
    kho = doc_json(KHO_JSON)
    if not kho:
        raise SystemExit("Chưa có state/bo_thu/kho.json. Chạy: scripts/kpi/tao-bo-thu.py")
    theo_ten = {}
    for it in kho:
        img = cv2.imread(os.path.join(THU_MUC, it["file"]))
        if img is None:
            continue
        e, _, _ = may.mot_anh(img)
        if e is not None:
            theo_ten.setdefault(it["label"], []).append(e)
    ten, tam = [], []
    for n in sorted(theo_ten):
        v = np.stack(theo_ten[n])
        if len(v) < MAU_TOI_THIEU:
            continue
        c = v.mean(0)
        ten.append(n)
        tam.append(c / (np.linalg.norm(c) + 1e-10))
    return ten, np.stack(tam)


def so_khop(ten, tam, e):
    s = tam @ (e / (np.linalg.norm(e) + 1e-10))
    o = np.argsort(s)[::-1]
    nhat = float(s[o[0]])
    nhi = float(s[o[1]]) if len(o) > 1 else -1.0
    if nhat < NGUONG or nhat - nhi < CACH_BIET:
        return None, nhat
    return ten[int(o[0])], nhat


# ---------------------------------------------------------------------------
# Chỉ số
# ---------------------------------------------------------------------------

def chi_so(cap):
    """cap: [(nhãn_thật, dự_đoán|None)], nhãn thật là tên người hoặc NGUOI_LA.

    Bài toán NHẬN DIỆN TẬP MỞ: hệ thống phải gọi đúng tên người có trong kho, và
    KHÔNG gọi tên ai với người lạ.
      precision = số lần gọi tên ĐÚNG / số lần gọi tên (bất kỳ ai)
      recall    = số lần gọi tên ĐÚNG / số ảnh của người có trong kho
      nhận nhầm người lạ = số ảnh người lạ bị gọi thành ai đó / số ảnh người lạ
    """
    goi_ten = [(t, d) for t, d in cap if d is not None]
    dung = sum(1 for t, d in goi_ten if t == d)
    co_trong_kho = [(t, d) for t, d in cap if t != NGUOI_LA]
    la = [(t, d) for t, d in cap if t == NGUOI_LA]
    p = dung / len(goi_ten) if goi_ten else 0.0
    r = dung / len(co_trong_kho) if co_trong_kho else 0.0
    f1 = 2 * p * r / (p + r) if p + r else 0.0
    return {
        "anh": len(cap), "nguoi_quen": len(co_trong_kho), "nguoi_la": len(la),
        "precision": p, "recall": r, "f1": f1,
        "nhan_nham_nguoi_la": (sum(1 for _, d in la if d is not None) / len(la)) if la else 0.0,
        "goi_sai_ten": sum(1 for t, d in goi_ten if t != d),
    }


def phan_vi(xs, q):
    s = sorted(xs)
    return s[min(len(s) - 1, int(round(q * (len(s) - 1))))] if s else 0.0
