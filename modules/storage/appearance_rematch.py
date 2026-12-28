"""Nhận diện lại TỪNG LƯỢT người lạ bằng kho khuôn mặt hiện tại (10/11/2026).

Trước đây bước sửa nhãn bỏ phiếu theo CẢ NHÃN ("Stranger 43" = mọi ảnh của mọi
lượt mang nhãn đó) và đòi quá nửa số ảnh ra cùng một người. Nhãn bị trộn nhiều
người thì không bao giờ đạt: ngày 10/11/2026 lượt 08:55 của "Người lạ 43" có cả 3
ảnh là Pham Van Son (0,58–0,62) nhưng nhãn 43 còn chứa ảnh của 3 người khác, Son
chỉ 6/15 ảnh — lượt đó mãi là người lạ.

Giờ mỗi lượt được quyết định bằng chính các ảnh mặt của lượt đó:
  - ảnh không dò lại được mặt, hoặc nhoè / rung (best_face.do_ro) thì KHÔNG bỏ
    phiếu — không bị tính là "không quen";
  - phiếu cho một người: điểm ≥ DIEM_MANH tính 2, còn lại (đã qua ngưỡng nhận
    0,40 + cách biệt 0,08 của face_identity.match) tính 1;
  - nhận khi người dẫn đầu đạt ≥ 2 điểm phiếu, có ít nhất 1/3 số ảnh tốt, và người
    thứ hai (nếu có) chỉ bằng ≤ 1/3 người dẫn đầu.
Một ảnh rõ khớp ≥ 0,50 là đủ (lượt 2 giây của Vu Thi Lieu ngày 10/11 chỉ có 1 ảnh,
0,54); một ảnh khớp yếu 0,40–0,50 thì chưa đủ.
"""
import os
from collections import defaultdict

DIEM_MANH = float(os.environ.get("REMATCH_STRONG_SCORE", "0.50"))
# Ngưỡng nhoè đo ở best_face (ảnh thu về 64 px), trên 302 ảnh người lạ ngày
# 10/11/2026: ảnh nhoè hẳn (Người lạ 418 lúc 09:44) nét 208; ảnh nhỏ mà vẫn rõ
# (Vu Thi Lieu 09:36) 432. HƯỚNG một mình không tin được: dải đèn ngang ở nền kéo nó
# xuống 0,17–0,32 ở cả ảnh rõ, nên chỉ phạt khi vừa lệch hướng vừa kém nét.
NET_TOI_THIEU = float(os.environ.get("REMATCH_MIN_SHARP64", "300"))
HUONG_TOI_THIEU = float(os.environ.get("REMATCH_MIN_DIR", "0.35"))
NET_KEM_HUONG = 800.0


def anh_tot(net, huong):
    if net is None or huong is None:
        return True  # không đo được thì không phạt
    if net < NET_TOI_THIEU:
        return False
    return not (huong < HUONG_TOI_THIEU and net < NET_KEM_HUONG)


def quyet_dinh_luot(phieu):
    """phieu: [(ten|None, diem, tot: bool), ...] — một phần tử cho mỗi ảnh có mặt.

    Trả về {"name", "score", "votes", "faces"} hoặc None.
    """
    tot = [p for p in phieu if p[2]]
    if not tot:
        return None
    trong_so, diem, so = defaultdict(float), defaultdict(list), defaultdict(int)
    for ten, d, _ in tot:
        if not ten:
            continue
        trong_so[ten] += 2.0 if d >= DIEM_MANH else 1.0
        diem[ten].append(d)
        so[ten] += 1
    if not trong_so:
        return None
    xep = sorted(trong_so.items(), key=lambda x: -x[1])
    ten, w = xep[0]
    if w < 2:
        return None
    if so[ten] * 3 < len(tot):
        return None
    if len(xep) > 1 and xep[1][1] * 3 > w:
        return None
    return {"name": ten, "score": round(sum(diem[ten]) / len(diem[ten]), 3),
            "votes": so[ten], "faces": len(tot)}


def nhan_dien_cac_luot(rows):
    """rows: [{"id", "anh": [url...]}] -> {id: ket_qua quyet_dinh_luot}."""
    from ..multi_task import face_identity
    from . import best_face, stranger_samples

    kho = face_identity.get_store()
    if not len(getattr(kho, "names", [])):
        return {}
    kq = {}
    for r in rows:
        phieu = []
        for u in (r.get("anh") or [])[:10]:
            d = stranger_samples.danh_gia_url(u)
            if d.get("emb") is None:
                continue
            try:
                net, huong = best_face._do_url(u)
            except Exception:
                net = huong = None
            ten, s, _g = kho.match(d["emb"])
            phieu.append((ten, float(s), anh_tot(net, huong)))
        m = quyet_dinh_luot(phieu)
        if m:
            kq[str(r.get("id"))] = m
    stranger_samples.luu()
    return kq
