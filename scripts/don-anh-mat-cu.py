#!/usr/bin/env python3
"""Áp luật ảnh mặt MỚI lên dữ liệu lịch sử ĐÃ LƯU.

Luật mới (xem modules/storage/person_data.py):
  · mỗi người trong một lượt xuất hiện chỉ giữ ĐÚNG MỘT ảnh;
  · ảnh phải thật sự là khuôn mặt, và là khuôn mặt đầy đủ.

Dữ liệu cũ không còn khung hình gốc để chấm lại theo điểm mốc, nên chỗ này dùng
phép mạnh nhất còn dùng được: DÒ LẠI khuôn mặt trên chính tấm ảnh đã lưu. Phép
này đã bắt đúng cả ba bản ghi rác tìm thấy bằng mắt ngày 9/9/2026 — hộp đèn trên
tường và hai tấm chỉ có cằm với trần nhà.

Xoá trên Cloudinary là VĨNH VIỄN, không có thùng rác. Luôn xem trước.

Dùng:
    python scripts/don-anh-mat-cu.py            # xem trước, không xoá
    python scripts/don-anh-mat-cu.py --apply    # làm thật
"""

import json
import os
import subprocess
import sys

import cv2
import numpy as np
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from modules.storage import person_data as pd  # noqa: E402

APPLY = "--apply" in sys.argv
MONGO = os.environ.get("MONGO_DB_URL", "mongodb://127.0.0.1:27017/TrienLamDB")


def mongo(js):
    ra = subprocess.run(["mongosh", MONGO, "--quiet", "--eval", js],
                        capture_output=True, text=True)
    if ra.returncode:
        raise RuntimeError(ra.stderr.strip() or "mongosh lỗi")
    return ra.stdout


def public_id(url):
    """Rút public_id từ URL Cloudinary. Cùng cách với scripts/cleanup-cloudinary.js."""
    try:
        duong = url.split("/upload/", 1)[1]
    except IndexError:
        return None
    phan = [p for p in duong.split("/") if p]
    while phan and (phan[0].startswith("v") and phan[0][1:].isdigit()
                    or (len(phan[0]) <= 4 and "_" in phan[0])):
        phan.pop(0)
    if not phan:
        return None
    return "/".join(phan).rsplit(".", 1)[0]


def tai(url):
    try:
        b = requests.get(url, timeout=30).content
        return cv2.imdecode(np.frombuffer(b, np.uint8), cv2.IMREAD_COLOR)
    except Exception:
        return None


def main():
    print("⚠️  CHẾ ĐỘ XOÁ THẬT\n" if APPLY else "👀 Xem trước — không xoá gì cả\n")

    ra = mongo(
        'db.personappearances.find({face_image_urls:{$exists:true,$ne:[]}})'
        '.sort({created_at:-1}).forEach(r=>print(JSON.stringify('
        '{id:String(r._id),ten:r.display_name||(r.person_info&&r.person_info.full_name),'
        'u:r.face_image_urls})))'
    )

    giu, bo = {}, []
    for dong in ra.strip().splitlines():
        if not dong.startswith("{"):
            continue
        r = json.loads(dong)
        dat = []
        for u in r["u"]:
            img = tai(u)
            if img is not None and pd._dung_la_mat(img):
                dat.append((pd._do_net(img) * (img.shape[0] * img.shape[1]) ** 0.25, u))
            else:
                bo.append(u)

        # Giữ tấm NÉT NHẤT, không phải tấm đầu tiên — cùng tiêu chí với luật mới.
        dat.sort(key=lambda x: x[0], reverse=True)
        moi = [u for _d, u in dat[:pd.MAX_FACE_CROPS]]
        bo.extend(u for _d, u in dat[pd.MAX_FACE_CROPS:])
        giu[r["id"]] = moi
        print(f'  {r["id"][-6:]}  {str(r["ten"])[:16]:<16} {len(r["u"])} -> {len(moi)} ảnh')

    print(f"\nGiữ lại {sum(len(v) for v in giu.values())} ảnh, xoá {len(bo)} ảnh")
    trong = [k for k, v in giu.items() if not v]
    if trong:
        print(f"  ({len(trong)} bản ghi không còn ảnh mặt nào — trang sẽ lùi về ảnh toàn khung)")

    if not APPLY:
        print("\nChạy lại với --apply để làm thật.")
        return

    import cloudinary
    import cloudinary.api
    from dotenv import load_dotenv
    load_dotenv(os.path.join(ROOT, "backend", ".env"))
    # Khai BẰNG TAY từng khoá, không dựa vào CLOUDINARY_URL.
    #
    # Thư viện cloudinary đọc CLOUDINARY_URL đúng MỘT LẦN lúc import. load_dotenv
    # chạy sau đó nên biến vào được os.environ mà thư viện không thấy — kết quả là
    # "Must supply cloud_name" ngay giữa chừng lượt xoá.
    cloudinary.config(
        cloud_name=os.environ["CLOUDINARY_CLOUD_NAME"],
        api_key=os.environ["CLOUDINARY_API_KEY"],
        api_secret=os.environ["CLOUDINARY_API_SECRET"],
        secure=True,
    )

    pids = [p for p in (public_id(u) for u in bo) if p]
    for i in range(0, len(pids), 100):
        cloudinary.api.delete_resources(pids[i:i + 100], resource_type="image")
        print(f"  đã xoá trên Cloudinary {min(i + 100, len(pids))}/{len(pids)}")

    doi = ";".join(
        f'db.personappearances.updateOne({{_id:ObjectId("{k}")}},'
        f'{{$set:{{face_image_urls:{json.dumps(v)}}}}})'
        for k, v in giu.items()
    )
    mongo(doi)
    print(f"  ✅ đã cập nhật {len(giu)} bản ghi")


if __name__ == "__main__":
    main()
