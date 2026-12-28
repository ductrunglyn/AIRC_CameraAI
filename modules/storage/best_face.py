"""Chọn ảnh mặt ĐẸP và RÕ NÉT nhất của một người — cho mail báo cáo hằng ngày.

Vì sao không dùng thẳng điểm q của stranger_samples.danh_gia_anh: q được làm để
LỌC ảnh huấn luyện (đạt/không đạt), nên độ nét bão hoà ở 120 — gần như mọi ảnh
mặt của hệ thống đều vượt, rồi phần còn lại của q thưởng cho ảnh TO hơn. Đo ngày
21/10/2026 trên 9 ảnh của Mai Van Hiep (30/9): tấm được chọn là tấm to nhất
(190 px), mà lại nhoè chuyển động thấy rõ; tấm nét nhất chỉ 89–102 px.

Hai thước đo thêm, đều đo sau khi THU NHỎ mọi ảnh về cùng 64 px (chỉ thu nhỏ, không
phóng to — phóng ảnh nhỏ lên làm nó nhoè oan, thu ảnh to xuống lại giấu bớt nhoè):

  NÉT    phương sai Laplacian @64 px. Đo: ảnh nét 1376–2757, ảnh nhoè 923–1178.
  HƯỚNG  tỉ lệ năng lượng gradient ngang/dọc (nhỏ chia lớn). Nhoè chuyển động
         xoá nét theo một hướng: ảnh nhoè 0,33–0,36, ảnh nét 0,53–0,91.

Điểm cuối = q × min(1, NÉT/1500)^0.5 × min(1, HƯỚNG/0.6). q vẫn giữ phần chính diện
và độ tin phát hiện — "đẹp" là nhìn thẳng, không chỉ nét.
"""
import threading

import cv2
import numpy as np
import requests

CO_DO = 64
NET_DU = 1500.0
HUONG_DU = 0.6
SO_UNG_VIEN = 8

_lock = threading.Lock()
_nho = {}  # url -> (net, huong); ảnh Cloudinary không đổi nội dung


def do_ro(img):
    """(NÉT, HƯỚNG) của một ảnh mặt đã cắt."""
    h = max(1, int(round(img.shape[0] * CO_DO / img.shape[1])))
    nho = cv2.resize(img, (CO_DO, h), interpolation=cv2.INTER_AREA)
    g = cv2.cvtColor(nho, cv2.COLOR_BGR2GRAY).astype(np.float32)
    net = float(cv2.Laplacian(g, cv2.CV_32F).var())
    gx = float(np.mean(cv2.Sobel(g, cv2.CV_32F, 1, 0) ** 2))
    gy = float(np.mean(cv2.Sobel(g, cv2.CV_32F, 0, 1) ** 2))
    huong = min(gx, gy) / max(gx, gy) if max(gx, gy) > 0 else 0.0
    return net, huong


def diem(q, net, huong):
    return float(q) * min(1.0, net / NET_DU) ** 0.5 * min(1.0, huong / HUONG_DU)


def _do_url(url):
    with _lock:
        if url in _nho:
            return _nho[url]
    r = requests.get(url, timeout=20)
    r.raise_for_status()
    img = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
    kq = do_ro(img)
    with _lock:
        _nho[url] = kq
    return kq


def chon(urls, danh_gia):
    """Ảnh đẹp nhất trong `urls`. danh_gia(url) -> {"ok","q","ly_do"} (stranger_samples.danh_gia_url).

    Ảnh đạt chất lượng luôn hơn ảnh không đạt. Chỉ SO_UNG_VIEN tấm q cao nhất được
    tải về đo độ nét — đủ để tìm tấm đẹp mà không tải hết cả trăm tấm của một ngày.
    Trả về {"url","q","score","sharp","dir","ok","ly_do"} hoặc None.
    """
    ds = [(u, danh_gia(u)) for u in dict.fromkeys(urls or [])]
    if not ds:
        return None
    ds.sort(key=lambda x: (bool(x[1]["ok"]), float(x[1]["q"])), reverse=True)
    co_dat = bool(ds[0][1]["ok"])
    ung_vien = [x for x in ds if bool(x[1]["ok"]) == co_dat][:SO_UNG_VIEN]

    tot = None
    for u, r in ung_vien:
        try:
            net, huong = _do_url(u)
        except Exception:
            continue
        s = diem(r["q"], net, huong)
        if tot is None or s > tot["score"]:
            tot = {"url": u, "q": r["q"], "score": round(s, 4), "sharp": round(net), "dir": round(huong, 2),
                   "ok": r["ok"], "ly_do": r["ly_do"]}
    if tot is None:  # không tải được tấm nào để đo: lấy theo q
        u, r = ung_vien[0]
        tot = {"url": u, "q": r["q"], "score": r["q"], "sharp": None, "dir": None, "ok": r["ok"], "ly_do": r["ly_do"]}
    return tot
