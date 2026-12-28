#!/usr/bin/env python3
"""Lấy khung camera thật để hiệu chỉnh INT8 và để kiểm bỏ sót mặt (28/12/2026).

Hai tập RỜI NHAU theo ngày, đều lấy từ video quay SAU ngày dựng bộ thử 363 ảnh
(30/11/2026) nên không trùng ảnh thử:
  state/bo_thu/khung_hieu_chinh/   ngày lẻ — chỉ dùng để hiệu chỉnh lượng tử hoá
  state/bo_thu/khung_danh_gia/     ngày chẵn — chỉ dùng để đánh giá

state/ nằm ngoài git: khung có người thật.
"""
import collections
import os
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import cv2
import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402
import modules  # noqa: E402,F401  gắn khoá nội bộ cho requests

API = os.getenv("NEXT_PUBLIC_API_BASE_URL") or "http://127.0.0.1:8081/api"
TU = datetime(2026, 12, 1)
SO_VIDEO, SO_KHUNG = 16, 10  # mỗi tập


def main():
    ds = []
    for trang in range(1, 9):
        r = requests.get(f"{API}/videos", params={"page": trang, "limit": 100, "has_people": "true"}, timeout=30).json()["data"]
        ds += r
        if not r or datetime.fromisoformat(r[-1]["start_time"].replace("Z", "")) < TU:
            break
    nhom = collections.defaultdict(list)
    for v in ds:
        t = datetime.fromisoformat(v["start_time"].replace("Z", "")) + timedelta(hours=7)
        cam = v.get("camera") or {}
        cam = str(cam.get("camera_id") or cam.get("_id") or cam) if isinstance(cam, dict) else str(cam)
        if t >= TU and v.get("video_url") and (v.get("video_bytes") or 0) < 8e6:
            nhom["hieu_chinh" if t.day % 2 else "danh_gia", cam].append(v["video_url"])
    for tap in ("hieu_chinh", "danh_gia"):
        ra = os.path.join(B.THU_MUC, f"khung_{tap}")
        os.makedirs(ra, exist_ok=True)
        cams = [c for t, c in nhom if t == tap]
        moi = max(1, SO_VIDEO // max(1, len(cams)))
        chon = []
        for c in cams:
            u = nhom[tap, c]
            chon += u[:: max(1, len(u) // moi)][:moi]

        def mot(iu):
            i, u = iu
            with tempfile.NamedTemporaryFile(suffix=".mp4") as f:
                f.write(requests.get(u, timeout=60).content)
                f.flush()
                cap = cv2.VideoCapture(f.name)
                n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
                dem = 0
                for k in range(SO_KHUNG):
                    cap.set(cv2.CAP_PROP_POS_FRAMES, int((k + 0.5) * n / SO_KHUNG))
                    ok, img = cap.read()
                    if ok:
                        cv2.imwrite(os.path.join(ra, f"v{i:02d}_{k:02d}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, 95])
                        dem += 1
                return dem

        with ThreadPoolExecutor(4) as ex:
            print(tap, "| camera:", len(cams), "| video:", len(chon), "| khung:", sum(ex.map(mot, enumerate(chon))))


if __name__ == "__main__":
    main()
