"""Gom các bản ghi NGƯỜI LẠ đã lưu theo khuôn mặt, và dựng sổ người lạ ban đầu.

Chạy MỘT lần khi chuyển sang sổ người lạ lưu xuống đĩa (1/10/2026). Trước đó nhãn
"Stranger N" chỉ sống 15 phút và đánh số lại từ 1 mỗi lần máy AI khởi động, nên
301 bản ghi người lạ mang 205 nhãn trong khi thực ra chỉ có khoảng 31 người — và
cùng một nhãn có thể là hai người khác nhau ở hai ngày khác nhau.

Cách làm: tính đặc trưng ArcFace của ảnh mặt đã cắt của từng bản ghi, rồi cho
chạy qua ĐÚNG thuật toán của sổ mới (stranger_registry.nhan_dien theo thứ tự thời
gian, sau đó gom_dinh_ky) — vừa gom dữ liệu cũ, vừa là phép thử thuật toán trên
dữ liệu thật. Cụm nào khớp người quen trong kho khuôn mặt thì chuyển hẳn sang
người đó (lượt ghi từ trước khi họ được ghi danh).

Không ghi thẳng vào CSDL (môi trường AI không có pymongo): xuất ra một KẾ HOẠCH
JSON, scripts/gom-nguoi-la-cu.sh áp dụng bằng mongosh.

    python scripts/gom_nguoi_la_cu.py --rows rows.json --plan plan.json [--dry-run]
    python scripts/gom_nguoi_la_cu.py --rows rows.json --plan plan.json --catch-up

--catch-up: chỉ gán nhãn cho các bản ghi còn mang nhãn kiểu cũ (tạo ra trong lúc
chuyển đổi), so với sổ ĐÃ CÓ trên đĩa, KHÔNG ghi lại sổ — máy AI đang giữ nó.
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import cv2
import numpy as np

GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, GOC)

from modules.multi_task import face_engine, face_identity, stranger_registry as sr  # noqa: E402

KHO_ANH = os.path.join(GOC, "state", "anh_mat_tam")


def _oid(x):
    return x["$oid"] if isinstance(x, dict) and "$oid" in x else str(x)


def _thoi_diem(x):
    if isinstance(x, dict) and "$date" in x:
        x = x["$date"]
    if not x:
        return None
    return datetime.fromisoformat(str(x).replace("Z", "+00:00")).timestamp()


def _tai(url):
    os.makedirs(KHO_ANH, exist_ok=True)
    p = os.path.join(KHO_ANH, hashlib.sha1(url.encode()).hexdigest() + ".jpg")
    if not os.path.exists(p):
        try:
            urllib.request.urlretrieve(url, p)
        except Exception as e:
            print(f"⚠️ Không tải được {url}: {e}")
            return None
    return p


def _dac_trung(eng, path):
    img = cv2.imread(path) if path else None
    if img is None:
        return None
    # Ảnh mặt đã cắt khá nhỏ; phóng lên để bộ dò bắt được.
    h, w = img.shape[:2]
    if max(h, w) < 160:
        f = 160 / max(h, w)
        img = cv2.resize(img, None, fx=f, fy=f)
    e = eng.embed_image(img)
    return None if e is None else e / (np.linalg.norm(e) + 1e-10)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rows", required=True, help="JSON xuất từ mongosh: các lượt của người lạ")
    ap.add_argument("--plan", required=True, help="nơi ghi kế hoạch đổi nhãn")
    ap.add_argument("--dry-run", action="store_true", help="không ghi sổ người lạ xuống đĩa")
    ap.add_argument("--catch-up", action="store_true")
    ap.add_argument("--sheets", help="thư mục ghi ảnh ghép từng cụm để soát bằng mắt")
    a = ap.parse_args()

    rows = json.load(open(a.rows))
    co_mat = [r for r in rows if r.get("face_image_urls")]
    with ThreadPoolExecutor(16) as ex:
        paths = list(ex.map(lambda r: _tai(r["face_image_urls"][0]), co_mat))

    eng = face_engine.get_engine()
    mau = []   # (thời điểm, _id, vector)
    for r, p in zip(co_mat, paths):
        v = _dac_trung(eng, p)
        t = _thoi_diem((r.get("appearances") or {}).get("start_time")) or _thoi_diem(r.get("created_at"))
        if v is not None and t is not None:
            mau.append((t, _oid(r["_id"]), v))
    mau.sort(key=lambda x: x[0])
    print(f"{len(rows)} bản ghi người lạ, {len(co_mat)} có ảnh mặt, {len(mau)} tính được đặc trưng")

    ke_hoach = {}   # _id -> {"label": ...} hoặc {"person": tên người quen}
    if a.catch_up:
        # So với sổ đang có, chỉ đọc.
        with sr._lock:
            sr._nap()
            for _t, rid, v in mau:
                e, diem = sr._gan_nhat(v)
                ke_hoach[rid] = {"label": e["label"] if e is not None and diem >= sr.SIMILARITY else "Unknown"}
    else:
        sr.reset()
        # Dữ liệu cũ trải dài hơn hạn quên 30 ngày: để nguyên hạn thì người lạ đầu
        # tiên bị quên giữa chừng, nhãn của họ mất khỏi sổ.
        sr.TTL = float("inf")
        nhan_cua = {}
        for t, rid, v in mau:
            nhan_cua[rid] = sr.nhan_dien(v, bay_gio=t)
        kho = face_identity.IdentityStore()
        doi = sr.gom_dinh_ky(kho)
        print(f"Gom: {sum(d['kind'] == 'merge' for d in doi)} lần gộp, "
              f"{sum(d['kind'] == 'promote' for d in doi)} nhãn chuyển sang người quen")

        # Đánh số lại GỌN 1..K theo lần đầu xuất hiện — số đếm thô có lỗ hổng sau
        # khi gộp (Stranger 1, 3, 7...), nhìn như thiếu người.
        with sr._lock:
            sr._entries.sort(key=lambda e: e["first_seen"])
            doi_so = {}
            for i, e in enumerate(sr._entries, start=1):
                doi_so[e["label"]] = sr.LABEL_FORMAT.format(n=i)
                e["n"], e["label"] = i, doi_so[e["label"]]
            sr._next_index = len(sr._entries) + 1
            for rid, nhan in nhan_cua.items():
                cuoi = sr._giai(nhan)
                if cuoi in doi_so:
                    ke_hoach[rid] = {"label": doi_so[cuoi]}
                else:
                    ke_hoach[rid] = {"person": cuoi}
            # Dữ liệu cũ đổi thẳng theo _id, không cần bí danh hay hàng chờ.
            sr._alias, sr._cho_dong_bo, sr._ban = {}, [], True

        so_nguoi = len(sr._entries)
        nguoi_quen = {}
        for v in ke_hoach.values():
            if "person" in v:
                nguoi_quen[v["person"]] = nguoi_quen.get(v["person"], 0) + 1
        print(f"Kết quả: {len(ke_hoach)} bản ghi -> {so_nguoi} người lạ"
              + (f", và {sum(nguoi_quen.values())} bản ghi về người quen {nguoi_quen}" if nguoi_quen else ""))
        if not a.dry_run:
            sr.luu()
            print(f"📒 Đã ghi sổ người lạ: {sr.TEP_LUU}")

    # Người lạ không có ảnh mặt thì không biết là ai: bỏ nhãn theo vết cũ (nhãn đó
    # có thể trùng số với nhãn mới của một người khác).
    for r in rows:
        rid = _oid(r["_id"])
        if rid not in ke_hoach and str(r.get("display_name") or "").startswith("Stranger "):
            ke_hoach[rid] = {"label": "Unknown"}

    if a.sheets:
        os.makedirs(a.sheets, exist_ok=True)
        anh = {_oid(r["_id"]): p for r, p in zip(co_mat, paths)}
        cum = {}
        for rid, v in ke_hoach.items():
            if rid in anh:
                cum.setdefault(v.get("label") or "=" + v["person"], []).append(anh[rid])
        for ten, ds in cum.items():
            chon = [ds[i] for i in np.linspace(0, len(ds) - 1, min(len(ds), 16)).astype(int)]
            o = [cv2.resize(cv2.imread(x), (80, 80)) for x in chon]
            while len(o) % 8:
                o.append(np.zeros((80, 80, 3), np.uint8))
            tam = np.vstack([np.hstack(o[i:i + 8]) for i in range(0, len(o), 8)])
            cv2.imwrite(os.path.join(a.sheets, f"{len(ds):03d}_{ten.replace(' ', '_')}.jpg"), tam)

    json.dump(ke_hoach, open(a.plan, "w"), ensure_ascii=False)
    print(f"Kế hoạch: {len(ke_hoach)} bản ghi -> {a.plan}")


if __name__ == "__main__":
    main()
