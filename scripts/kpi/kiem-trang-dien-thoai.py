#!/usr/bin/env python3
"""Kiểm tra trang đo trên điện thoại cho KẾT QUẢ NHẬN DIỆN giống hệ thống.

Trang (scripts/kpi/do-tren-dien-thoai.html) viết lại bằng JavaScript các bước
độn viền, thu nhỏ, giải mã SCRFD, căn chỉnh và so khớp. Script này chạy lại đúng
những ảnh đó bằng mã Python của hệ thống (bo_thu.BoMay — cùng lớp FaceDetector,
FaceEmbedder, align_face) rồi so từng ảnh:

  - cùng thấy / không thấy mặt
  - cùng kết luận (tên người hoặc "không gọi tên")
  - chênh lệch điểm cosine với người khớp nhất

  python scripts/kpi/kiem-trang-dien-thoai.py                    # kết quả điện thoại mới nhất
  python scripts/kpi/kiem-trang-dien-thoai.py <tệp dien-thoai-*.json>

Chỉ có nghĩa với kết quả chạy ở chế độ "Đầy đủ".
"""
import glob
import json
import os
import statistics
import sys

import cv2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402


def main():
    if len(sys.argv) > 1:
        tep = sys.argv[1]
    else:
        ds = sorted(glob.glob(os.path.join(B.THU_MUC, "ket-qua", "dien-thoai-*.json")))
        if not ds:
            raise SystemExit("Chưa có kết quả nào từ trang đo trên điện thoại.")
        tep = ds[-1]
    goc = B.doc_json(tep)["tho"]
    nhom = {t: f"n{i:02d}" for i, t in enumerate(sorted({it["label"] for it in B.doc_json(B.KHO_JSON)}))}
    file_theo_id = {it["id"]: it["file"] for it in B.doc_json(B.MANIFEST)["anh"]}
    print(f"Kết quả: {os.path.relpath(tep, B.GOC)} — thiết bị '{goc['thiet_bi'].get('ten')}'\n")

    for c in goc["cau_hinh"]:
        if c.get("du_doan") is None:
            print(f"{c['ten']}: chế độ nhanh, không có kết quả nhận diện để so.")
            continue
        may = B.BoMay(B.cau_hinh(c["ten"]), 2)
        ten_kho, tam = B.dung_kho(may)
        kho_py = sorted(nhom[t] for t in ten_kho)
        cung_mat = cung_kl = 0
        chenh, lech = [], []
        for id_, nhom_js, diem_js in c["du_doan"]:
            e, _, _ = may.mot_anh(cv2.imread(os.path.join(B.THU_MUC, file_theo_id[id_])))
            if e is None:
                du_py, diem_py = None, None
            else:
                du, diem_py = B.so_khop(ten_kho, tam, e)
                du_py = nhom[du] if du else None
            if (diem_js is None) == (diem_py is None):
                cung_mat += 1
            if nhom_js == du_py and (diem_js is None) == (diem_py is None):
                cung_kl += 1
            else:
                lech.append((id_, nhom_js, du_py, diem_js, None if diem_py is None else round(diem_py, 4)))
            if diem_js is not None and diem_py is not None:
                chenh.append(abs(diem_js - diem_py))
        n = len(c["du_doan"])
        print(f"{c['ten']}: {n} ảnh thử")
        print(f"  kho: trang {len(c.get('kho_co') or [])} người, Python {len(kho_py)} người"
              + ("" if sorted(c.get("kho_co") or []) == kho_py else "  ← KHÁC"))
        print(f"  cùng thấy/không thấy mặt: {cung_mat}/{n}")
        print(f"  cùng kết luận:            {cung_kl}/{n} ({cung_kl / n * 100:.1f}%)")
        if chenh:
            print(f"  chênh điểm cosine: trung vị {statistics.median(chenh):.4f}, "
                  f"p95 {B.phan_vi(chenh, 0.95):.4f}, lớn nhất {max(chenh):.4f}")
        for x in lech[:10]:
            print(f"    lệch: ảnh {x[0]}  trang={x[1]} ({x[3]})  python={x[2]} ({x[4]})")
        print()


if __name__ == "__main__":
    main()
