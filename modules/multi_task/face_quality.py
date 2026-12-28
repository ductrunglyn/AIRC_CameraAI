"""Chấm chất lượng MỘT khuôn mặt trong khung hình — dùng chung cho bộ bám vết, chọn
ảnh mặt để lưu và nhận diện lại lúc tải video (10/11/2026).

Vì sao cần: trước đây mỗi chỗ một thước đo. Bộ bám vết dùng phương sai Laplacian
thô trên khung mặt với ngưỡng 30 — gần như mọi khung đều qua, nên khung nhoè,
nghiêng, xa vẫn bỏ phiếu "không quen" và chốt người lạ sau 5 khung đầu (ngày
10/11/2026: Pham Van Son bị chốt "Người lạ 43" trong khi cả 3 ảnh lưu lại của
lượt đó đều khớp Son 0,58–0,62). Chọn ảnh lưu dùng Laplacian thô trên ảnh đã nới
lề — số đo bị dải đèn trên trần và mép áo kéo lên, ảnh nhoè vẫn được chọn.

ĐO TRÊN ĐÚNG VÙNG MẶT (không nới lề), thu về cùng 64 px như best_face.do_ro:
  NÉT    trên 302 ảnh người lạ đã lưu: nhoè hẳn 42–54 (Người lạ 418 lúc 09:44,
         Người lạ 369), mềm nhưng còn nhận ra được 86–180, rõ vài trăm–2900.
  HƯỚNG  nhoè chuyển động xoá nét theo một hướng: 0,20 ở ảnh nhoè; ảnh rõ phần
         lớn ≥ 0,4 (vẫn có ảnh rõ 0,21 — nên HƯỚNG chỉ giảm điểm, không loại).
  LỆCH MŨI  |mũi − giữa hai mắt| / khoảng cách hai mắt: 0 chính diện, 0,5 nghiêng.
"""
import os

import cv2
import numpy as np

CO_DO = 64
# Ngưỡng ẢNH NHOÈ — không dùng để lưu, không bỏ phiếu.
NET_NHOE = float(os.environ.get("FACE_BLUR_SHARP64", "70"))
# Ngưỡng KHUNG TỐT — đủ để tin một kết luận "không giống ai trong kho".
TOT_RONG = int(os.environ.get("FACE_GOOD_MIN_PX", "60"))
TOT_NET = float(os.environ.get("FACE_GOOD_SHARP64", "100"))
TOT_HUONG = float(os.environ.get("FACE_GOOD_DIR", "0.30"))
TOT_LECH = float(os.environ.get("FACE_GOOD_YAW", "0.35"))
TOT_DO_TIN = float(os.environ.get("FACE_GOOD_DET", "0.60"))


def do_ro(img):
    """(NÉT, HƯỚNG) của một vùng ảnh, thu (hoặc phóng) về rộng 64 px."""
    if img is None or img.size == 0:
        return 0.0, 0.0
    h = max(1, int(round(img.shape[0] * CO_DO / max(1, img.shape[1]))))
    nho = cv2.resize(img, (CO_DO, h), interpolation=cv2.INTER_AREA)
    g = cv2.cvtColor(nho, cv2.COLOR_BGR2GRAY).astype(np.float32) if nho.ndim == 3 else nho.astype(np.float32)
    net = float(cv2.Laplacian(g, cv2.CV_32F).var())
    gx = float(np.mean(cv2.Sobel(g, cv2.CV_32F, 1, 0) ** 2))
    gy = float(np.mean(cv2.Sobel(g, cv2.CV_32F, 0, 1) ** 2))
    huong = min(gx, gy) / max(gx, gy) if max(gx, gy) > 0 else 0.0
    return net, huong


def lech_mui(kps):
    """Độ nghiêng mặt từ 5 điểm mốc. Không có điểm mốc -> 0,5 (coi như nghiêng vừa)."""
    if kps is None or len(kps) < 3:
        return 0.5
    (lex, ley), (rex, rey), (nx, _ny) = [(float(p[0]), float(p[1])) for p in kps[:3]]
    kc = ((rex - lex) ** 2 + (rey - ley) ** 2) ** 0.5
    if kc <= 1:
        return 1.0
    return abs(nx - (lex + rex) / 2.0) / kc


def cham(img, box, kps=None, det_score=1.0):
    """Chấm một khuôn mặt. Trả về dict:
        q     điểm 0..1 để XẾP HẠNG (nét × đúng hướng × chính diện × cỡ × độ tin)
        tot   đủ tốt để tin cả kết luận "không quen"
        nhoe  nhoè hẳn — không lưu, không bỏ phiếu
        net, huong, lech, rong
    """
    x1, y1, x2, y2 = [int(round(float(v))) for v in box[:4]]
    rong = x2 - x1
    h, w = img.shape[:2]
    vung = img[max(0, y1):min(h, y2), max(0, x1):min(w, x2)]
    net, huong = do_ro(vung)
    lech = lech_mui(kps)
    det = float(det_score or 0.0)
    q = (min(1.0, net / 400.0) ** 0.5 * min(1.0, huong / 0.45) * max(0.25, 1.0 - lech)
         * min(1.0, max(rong, 0) / 120.0) ** 0.5 * min(1.0, det))
    tot = (rong >= TOT_RONG and net >= TOT_NET and huong >= TOT_HUONG
           and lech <= TOT_LECH and det >= TOT_DO_TIN)
    return {"q": float(q), "tot": bool(tot), "nhoe": net < NET_NHOE,
            "net": net, "huong": huong, "lech": lech, "rong": rong}


def mau_dai_dien(embs, trong_so):
    """Vector đại diện của cả một vết: trung bình có trọng số các vector đã chuẩn
    hoá, rồi chuẩn hoá lại. None nếu không có gì."""
    if not len(embs):
        return None
    E = np.stack([np.asarray(e, np.float32) / (np.linalg.norm(e) + 1e-10) for e in embs])
    w = np.asarray(trong_so, np.float32).reshape(-1, 1)
    v = (E * np.maximum(w, 1e-3)).sum(0)
    return v / (np.linalg.norm(v) + 1e-10)
