"""Chọn mẫu khuôn mặt cho hồ sơ người lạ — dữ liệu cho trang Duyệt người lạ.

Mỗi người lạ ("Stranger 14") có nhiều ảnh mặt đã cắt, mỗi lượt xuất hiện một đến
vài tấm. Trước khi quản trị viên duyệt người đó thành "Người cũ N" hay nhân sự,
ta cần biết TRONG ĐÓ bao nhiêu tấm dùng được để huấn luyện, và chọn ra bộ tốt
nhất (tối đa SO_MAU tấm):

  1. ĐẠT CHẤT LƯỢNG — dò lại được khuôn mặt, đủ to, đủ nét, không quá tối/sáng.
  2. ĐÚNG NGƯỜI — giống tâm khuôn mặt của chính nhãn đó. Nhãn gộp nhầm hai người
     thì ảnh của người kia bị loại, không lọt vào dữ liệu huấn luyện.
  3. KHÁC NHAU — bỏ tấm gần như trùng một tấm đã chọn (đứng yên nhiều khung liền).

Kết quả từng ảnh được nhớ trong state/mau_nguoi_la.npz theo URL — ảnh Cloudinary
không bao giờ đổi nội dung, nên mỗi tấm chỉ tải và chấm đúng một lần (tiết kiệm
hạn mức Cloudinary đang vượt).

Cách tính đặc trưng giống hệt lúc ghi danh (face_training.embed_image): độn viền
cho SCRFD tìm được mặt cắt sát, rồi lấy mặt lớn nhất.
"""
import json
import os
import threading

import cv2
import numpy as np
import requests

SO_MAU = int(os.environ.get("STRANGER_SAMPLES_MAX", "30"))
TOI_THIEU = int(os.environ.get("STRANGER_SAMPLES_MIN", "6"))
# Ngưỡng chất lượng — đo trên ảnh mặt thật của hệ thống ngày 2/10/2026 (xem
# tests/test_stranger_review.py và ghi chú ở danh_gia()).
MAT_NHO_NHAT = int(os.environ.get("STRANGER_SAMPLE_MIN_PX", "48"))
DO_TIN_THAP_NHAT = float(os.environ.get("STRANGER_SAMPLE_MIN_DET", "0.60"))
DO_NET_THAP_NHAT = float(os.environ.get("STRANGER_SAMPLE_MIN_SHARP", "20"))
# Giống tâm nhãn tối thiểu để coi là đúng người (cùng thang với sổ người lạ: 0,50).
GIONG_TAM = float(os.environ.get("STRANGER_SAMPLE_MIN_SIM", "0.45"))
# Hai tấm giống nhau hơn mức này coi là trùng, chỉ giữ tấm tốt hơn.
TRUNG = float(os.environ.get("STRANGER_SAMPLE_DUP", "0.93"))

TEP_LUU = os.environ.get(
    "STRANGER_SAMPLES_PATH",
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__)))), "state", "mau_nguoi_la.npz"),
)

_lock = threading.RLock()
# url -> {"ok": bool, "q": float, "ly_do": str, "emb": np.ndarray|None}
_cache = {}
_da_nap = False
_ban = False


def _nap():
    global _da_nap
    if _da_nap:
        return
    _da_nap = True
    if not os.path.exists(TEP_LUU):
        return
    try:
        d = np.load(TEP_LUU, allow_pickle=False)
        meta = json.loads(str(d["meta"]))
        embs = d["embs"]
        for i, m in enumerate(meta):
            _cache[m["url"]] = {"ok": m["ok"], "q": m["q"], "ly_do": m["ly_do"],
                                "emb": embs[m["e"]] if m["e"] >= 0 else None}
    except Exception as e:
        print(f"⚠️ Không đọc được bộ nhớ mẫu người lạ {TEP_LUU}: {e}")


def luu():
    global _ban
    with _lock:
        if not _ban:
            return
        meta, embs = [], []
        for url, r in _cache.items():
            e = -1
            if r["emb"] is not None:
                e = len(embs)
                embs.append(np.asarray(r["emb"], dtype=np.float32))
            meta.append({"url": url, "ok": r["ok"], "q": r["q"], "ly_do": r["ly_do"], "e": e})
        os.makedirs(os.path.dirname(TEP_LUU), exist_ok=True)
        tmp = TEP_LUU + ".tmp.npz"
        np.savez(tmp, meta=json.dumps(meta),
                 embs=np.stack(embs) if embs else np.empty((0, 512), np.float32))
        os.replace(tmp, TEP_LUU)
        _ban = False


def _do_net(img):
    try:
        return float(cv2.Laplacian(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var())
    except Exception:
        return 0.0


def danh_gia_anh(img):
    """Chấm MỘT ảnh mặt đã cắt. Trả về {"ok", "q", "ly_do", "emb"}."""
    from ..multi_task.face_engine import get_engine

    if img is None or img.size == 0:
        return {"ok": False, "q": 0.0, "ly_do": "ảnh hỏng", "emb": None}
    engine = get_engine()
    # Độn viền như lúc ghi danh — mặt cắt sát chiếm kín khung thì SCRFD không thấy.
    vien = int(max(img.shape[:2]) * 0.5)
    pad = cv2.copyMakeBorder(img, vien, vien, vien, vien, cv2.BORDER_REPLICATE)
    dets = engine.detect(pad)
    if not dets:
        return {"ok": False, "q": 0.0, "ly_do": "không thấy khuôn mặt", "emb": None}
    box, kps, diem = max(dets, key=lambda d: (d[0][2] - d[0][0]) * (d[0][3] - d[0][1]))
    rong = float(box[2] - box[0])
    _kept, embs = engine.embed_boxes(pad, [(box, kps, diem)])
    emb = embs[0] if len(embs) else None
    if emb is None:
        return {"ok": False, "q": 0.0, "ly_do": "không căn chỉnh được", "emb": None}

    net = _do_net(img)
    sang = float(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).mean())
    ly_do = ""
    if rong < MAT_NHO_NHAT:
        ly_do = "mặt quá nhỏ"
    elif float(diem) < DO_TIN_THAP_NHAT:
        ly_do = "mặt bị che hoặc nghiêng"
    elif net < DO_NET_THAP_NHAT:
        ly_do = "ảnh nhoè"
    elif sang < 35 or sang > 225:
        ly_do = "quá tối hoặc quá sáng"

    # Chính diện: mũi càng gần giữa hai mắt càng tốt.
    chinh_dien = 1.0
    if kps is not None and len(kps) >= 3:
        (lx, ly), (rx, ry), (nx, _ny) = [(float(p[0]), float(p[1])) for p in kps[:3]]
        kc = ((rx - lx) ** 2 + (ry - ly) ** 2) ** 0.5
        if kc > 1:
            chinh_dien = max(0.25, 1.0 - abs(nx - (lx + rx) / 2.0) / kc)
    q = float(diem) * chinh_dien * min(1.0, rong / 112.0) * min(1.0, net / 120.0) ** 0.5
    v = np.asarray(emb, dtype=np.float32)
    v = v / (np.linalg.norm(v) + 1e-10)
    return {"ok": not ly_do, "q": round(q, 4), "ly_do": ly_do, "emb": v}


def danh_gia_url(url):
    with _lock:
        _nap()
        if url in _cache:
            return _cache[url]
    try:
        r = requests.get(url, timeout=20)
        r.raise_for_status()
        img = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
        kq = danh_gia_anh(img)
    except Exception as e:
        # Lỗi mạng: KHÔNG nhớ — lần sau thử lại.
        print(f"⚠️ Không chấm được ảnh mẫu {url[-40:]}: {e}")
        return {"ok": False, "q": 0.0, "ly_do": "không tải được", "emb": None}
    global _ban
    with _lock:
        _cache[url] = kq
        _ban = True
    return kq


def chon_mau(label, urls, tam=None, toi_da=SO_MAU):
    """Chọn bộ mẫu huấn luyện cho một người lạ.

    tam: None (mặc định) = tính từ chính các ảnh đạt — lặp hai lần, lần hai bỏ tấm
    lệch xa để một tấm của người khác không kéo lệch tâm. KHÔNG truyền tâm của sổ
    người lạ vào đây: sổ chỉ giữ vector một khung hình lúc camera chốt "người lạ",
    có khi lệch hẳn ảnh đã lưu (đo 2/10/2026: 0,08–0,15 với chính ảnh của nhãn).

    Trả về {"label", "total", "good", "selected": [{"url","q","sim"}], "rejected": {lý do: số}}.
    """
    ket = [(u, danh_gia_url(u)) for u in dict.fromkeys(urls or [])]
    luu()
    loai = {}
    dat = []
    for u, r in ket:
        if r["ok"] and r["emb"] is not None:
            dat.append((u, r))
        else:
            loai[r["ly_do"] or "không dùng được"] = loai.get(r["ly_do"] or "không dùng được", 0) + 1

    if dat:
        E = np.stack([r["emb"] for _u, r in dat])
        if tam is None:
            c = E.mean(0)
            c /= np.linalg.norm(c) + 1e-10
            gan = E[(E @ c) >= GIONG_TAM]
            if len(gan):
                c = gan.mean(0)
                c /= np.linalg.norm(c) + 1e-10
            tam = c
        tam = np.asarray(tam, dtype=np.float32)
        sims = E @ tam
    else:
        sims = np.array([])

    dung_nguoi = []
    for (u, r), s in zip(dat, sims):
        if s >= GIONG_TAM:
            dung_nguoi.append((u, r, float(s)))
        else:
            loai["không giống phần còn lại"] = loai.get("không giống phần còn lại", 0) + 1

    dung_nguoi.sort(key=lambda x: x[1]["q"], reverse=True)
    chon, embs = [], []
    trung = 0
    for u, r, s in dung_nguoi:
        if embs and float(np.max(np.stack(embs) @ r["emb"])) > TRUNG:
            trung += 1
            continue
        chon.append({"url": u, "q": r["q"], "sim": round(s, 3)})
        embs.append(r["emb"])
        if len(chon) >= toi_da:
            break
    if trung:
        loai["trùng ảnh đã chọn"] = trung

    return {
        "label": label,
        "total": len(ket),
        # Số ảnh KHÁC NHAU dùng được (không tính ảnh trùng) — con số quyết định có
        # đủ để huấn luyện hay không.
        "good": len(chon),
        "selected": chon,
        "rejected": loai,
        "enough": len(chon) >= TOI_THIEU,
    }


def tam_tu_mau(urls):
    """Tâm của những ảnh mẫu đạt — dùng để so lại một nhãn với kho khuôn mặt."""
    vs = [r["emb"] for r in (danh_gia_url(u) for u in urls) if r["ok"] and r["emb"] is not None]
    luu()
    if not vs:
        return None
    c = np.stack(vs).mean(0)
    return c / (np.linalg.norm(c) + 1e-10)
