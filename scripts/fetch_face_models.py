#!/usr/bin/env python3
"""Tải model khuôn mặt (SCRFD + ArcFace) về máy.

Chỉ cần chạy một lần, hoặc khi dựng lại máy. Model nằm ngoài kho mã vì nặng
~17 MB (buffalo_s) / ~281 MB (buffalo_l).

    python scripts/fetch_face_models.py            # bộ nhẹ, đang dùng
    python scripts/fetch_face_models.py buffalo_l  # bộ nặng, chính xác hơn chút
"""

import io
import os
import sys
import zipfile
import urllib.request

ROOT = os.path.expanduser(os.environ.get("INSIGHTFACE_ROOT", "~/.insightface/models"))
BASE = "https://github.com/deepinsight/insightface/releases/download/v0.7"

PACKS = {
    "buffalo_s": ["det_500m.onnx", "w600k_mbf.onnx"],
    "buffalo_l": ["det_10g.onnx", "w600k_r50.onnx"],
}


def fetch(pack):
    need = PACKS[pack]
    folder = os.path.join(ROOT, pack)
    if all(os.path.exists(os.path.join(folder, f)) for f in need):
        print(f"✓ {pack}: đã có đủ {', '.join(need)}")
        return

    os.makedirs(folder, exist_ok=True)
    url = f"{BASE}/{pack}.zip"
    print(f"⬇  Tải {url} …")
    with urllib.request.urlopen(url, timeout=300) as r:
        blob = r.read()
    print(f"   {len(blob) / 1e6:.1f} MB, đang giải nén…")

    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        for member in z.namelist():
            name = os.path.basename(member)
            # Gói chứa cả model tuổi/giới tính và điểm mốc 106 điểm — không dùng.
            if name in need:
                with z.open(member) as src, open(os.path.join(folder, name), "wb") as dst:
                    dst.write(src.read())
                print(f"   ✓ {name}")

    missing = [f for f in need if not os.path.exists(os.path.join(folder, f))]
    if missing:
        raise SystemExit(f"❌ Thiếu {missing} trong {url}")
    print(f"✅ {pack} sẵn sàng tại {folder}")


if __name__ == "__main__":
    packs = sys.argv[1:] or ["buffalo_s"]
    for p in packs:
        if p not in PACKS:
            raise SystemExit(f"Không biết bộ '{p}'. Chọn: {list(PACKS)}")
        fetch(p)
