#!/usr/bin/env python3
"""Cấu hình dò tối ưu bỏ sót bao nhiêu mặt trên KHUNG CAMERA THẬT (28/12/2026).

Bộ thử 363 ảnh là mặt đã cắt sẵn, mặt luôn đủ lớn, nên không thấy được việc dò ở độ
phân giải thấp làm mất mặt nhỏ. Script này chạy trên từng khung 1280×720 của video
quay tại Hub: lấy mặt do cấu hình gốc (FP32, dò 480) thấy làm mốc, xem cấu hình khác
còn thấy bao nhiêu, chia theo bề rộng mặt. Hệ thống chỉ NHẬN DIỆN mặt rộng ≥ 50 px.

Mốc là kết quả của mô hình gốc, không phải nhãn người: đây là tỉ lệ GIỮ LẠI so với
gốc, không phải recall tuyệt đối. Chạy bằng Python trên iMac — số đếm mặt không phụ
thuộc tốc độ máy.

  python scripts/kpi/bo-sot-khung-that.py [--cach 1]   → state/bo_thu/ket-qua/bo-sot-khung-that-<thời gian>.json
"""
import argparse
import glob
import os
import sys
import time

import cv2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402

VIDEO = os.path.join(B.THU_MUC, "video", "son_20261110.mp4")
NHOM = [("< 40 px", 0, 40), ("40–49 px", 40, 50), ("50–59 px", 50, 60), ("≥ 60 px", 60, 10**6)]


def iou(a, b):
    x1, y1, x2, y2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    g = max(0, x2 - x1) * max(0, y2 - y1)
    return g / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - g + 1e-9)


def khung(anh, cach):
    if anh:
        for p in sorted(glob.glob(os.path.join(B.THU_MUC, anh, "*.jpg")))[::cach]:
            yield cv2.imread(p)
        return
    cap, i = cv2.VideoCapture(VIDEO), 0
    while True:
        ok, f = cap.read()
        if not ok:
            return
        if i % cach == 0:
            yield f
        i += 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cach", type=int, default=1, help="lấy 1 khung trong mỗi N khung")
    ap.add_argument("--anh", help="thư mục khung .jpg thay cho video, ví dụ khung_danh_gia")
    ap.add_argument("--cau-hinh", nargs="*", default=["do320", "int8_do_320"])
    a = ap.parse_args()
    may = {c: B.BoMay(B.cau_hinh(c), 2) for c in ["goc", *a.cau_hinh]}
    dem = {n: {"goc": 0, **{c: 0 for c in a.cau_hinh}} for n, _, _ in NHOM}
    them = {c: 0 for c in a.cau_hinh}
    dung = 0
    for f in khung(a.anh, a.cach):
        dung += 1
        hop = {c: [d[0] for d in m.detector.detect(f, m.det_size)] for c, m in may.items()}
        for g in hop["goc"]:
            n = next(t for t, lo, hi in NHOM if lo <= g[2] - g[0] < hi)
            dem[n]["goc"] += 1
            for c in a.cau_hinh:
                dem[n][c] += any(iou(g, h) >= 0.4 for h in hop[c])
        for c in a.cau_hinh:
            them[c] += sum(all(iou(g, h) < 0.4 for g in hop["goc"]) for h in hop[c])
    lon = {c: sum(dem[n][c] for n in ("50–59 px", "≥ 60 px")) for c in ["goc", *a.cau_hinh]}
    print(f"{dung} khung")
    print("| Bề rộng mặt | Gốc thấy | " + " | ".join(a.cau_hinh) + " |")
    for n, _, _ in NHOM:
        g = dem[n]["goc"]
        print(f"| {n} | {g} | " + " | ".join(f"{dem[n][c]} ({dem[n][c] / g * 100:.0f}%)" if g else "—" for c in a.cau_hinh) + " |")
    print(f"| **≥ 50 px (cỡ nhận diện)** | {lon['goc']} | " + " | ".join(f"{lon[c]} ({lon[c] / max(1, lon['goc']) * 100:.0f}%)" for c in a.cau_hinh) + " |")
    print("Thấy thêm mà gốc không thấy:", them)
    B.ghi_json(os.path.join(B.THU_MUC, "ket-qua", time.strftime("bo-sot-khung-that-%Y%m%d-%H%M%S.json")),
               {"nguon": a.anh or os.path.basename(VIDEO), "so_khung": dung, "dem": dem, "tu_50px": lon, "them": them})


if __name__ == "__main__":
    main()
