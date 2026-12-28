#!/usr/bin/env python3
"""Gợi ý nhãn cho 363 ảnh thử, để người kiểm tra biết ảnh nào cần soi kỹ (28/12/2026).

Trang gán nhãn (gan-nhan.py) vốn chỉ có MỘT nguồn đề xuất: kết luận của hệ thống
lúc chạy thật (nhận diện theo cả vệt bám, nhiều khung hình). Người kiểm tra không
biết ảnh nào đáng ngờ nên phải soi đều 363 ảnh.

Script này thêm nguồn THỨ HAI, độc lập về cách tính: đối chiếu RIÊNG ảnh cắt đó
với ảnh mẫu trong kho (state/bo_thu/kho) theo hai cách —
  * tâm từng người, đúng luật camera (điểm ≥ 0,40, hơn người thứ hai ≥ 0,08);
  * 7 ảnh mẫu giống nhất, bỏ phiếu.
Ảnh "cần xem" khi các nguồn không khớp nhau, điểm sát ngưỡng, hoặc không dò được mặt.

NHÃN GỢI Ý KHÔNG PHẢI NHÃN THẬT. Nhãn thật là nhãn người xác nhận (nhan.json).
Nhãn đề xuất mặc định vẫn là kết luận của hệ thống — KHÔNG lấy kết quả đối chiếu
đơn ảnh làm nhãn sẵn, vì chính phép đối chiếu đó (cấu hình "goc") là thứ đem đi
chấm điểm: lấy nó làm đáp án thì cấu hình gốc tự chấm mình đúng.

  python scripts/kpi/goi-y-nhan.py      → ghi state/bo_thu/goi-y.json
"""
import os
import sys
import time

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402

GOI_Y = os.path.join(B.THU_MUC, "goi-y.json")
K = 7
SAT_NGUONG = 0.06  # điểm nằm trong ±0,06 quanh ngưỡng 0,40 là "sát ngưỡng"


def main():
    t0 = time.time()
    may = B.BoMay(B.cau_hinh("goc"))
    kho = B.doc_json(B.KHO_JSON)
    vec, nhan_kho = [], []
    for it in kho:
        img = cv2.imread(os.path.join(B.THU_MUC, it["file"]))
        if img is None:
            continue
        e, _, _ = may.mot_anh(img)
        if e is not None:
            vec.append(e / (np.linalg.norm(e) + 1e-10))
            nhan_kho.append(it["label"])
    vec = np.stack(vec)
    ten, tam = B.dung_kho(may)
    print(f"Kho: {len(vec)} ảnh mẫu, {len(ten)} người có đủ mẫu ({time.time() - t0:.0f}s)")

    m = B.doc_json(B.MANIFEST)
    ra = {}
    for a in m["anh"]:
        img = cv2.imread(os.path.join(B.THU_MUC, a["file"]))
        e = None if img is None else may.mot_anh(img)[0]
        r = {"he_thong": a["de_xuat"]}
        if e is None:
            r.update(khong_mat=True, tam=None, knn=None, diem=None, ung_vien=[])
        else:
            e = e / (np.linalg.norm(e) + 1e-10)
            s = tam @ e
            o = np.argsort(s)[::-1][:3]
            khop, nhat = B.so_khop(ten, tam, e)
            sk = vec @ e
            ok = np.argsort(sk)[::-1][:K]
            phieu = {}
            for i in ok:
                if sk[i] >= B.NGUONG:
                    phieu[nhan_kho[i]] = phieu.get(nhan_kho[i], 0) + 1
            knn = max(phieu, key=phieu.get) if phieu and max(phieu.values()) >= (K + 1) // 2 else None
            r.update(
                khong_mat=False,
                tam=khop or B.NGUOI_LA,
                knn=knn or B.NGUOI_LA,
                diem=round(nhat, 3),
                ung_vien=[{"ten": ten[int(i)], "diem": round(float(s[i]), 3)} for i in o],
            )
        # Lý do cần xem — để trang xếp những ảnh này lên đầu.
        ly_do = []
        if r["khong_mat"]:
            ly_do.append("không dò được mặt")
        else:
            if r["tam"] != a["de_xuat"]:
                ly_do.append("đối chiếu ảnh mẫu khác kết luận hệ thống")
            if r["knn"] != r["tam"]:
                ly_do.append("hai cách đối chiếu không khớp")
            if abs(r["diem"] - B.NGUONG) <= SAT_NGUONG:
                ly_do.append("điểm sát ngưỡng")
        r["can_xem"] = ly_do
        ra[a["id"]] = r

    n = sum(1 for r in ra.values() if r["can_xem"])
    B.ghi_json(GOI_Y, {"luc": time.strftime("%Y-%m-%dT%H:%M:%S"), "mo_hinh": "goc (FP32, dò 480)",
                       "nguong": B.NGUONG, "goi_y": ra})
    print(f"{len(ra)} ảnh, {n} ảnh cần xem → {GOI_Y} ({time.time() - t0:.0f}s)")


if __name__ == "__main__":
    main()
