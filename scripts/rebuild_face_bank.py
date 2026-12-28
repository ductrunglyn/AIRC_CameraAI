#!/usr/bin/env python3
"""Dựng lại kho khuôn mặt từ ảnh thật trong CSDL, bằng bộ máy ArcFace mới.

Chạy một lần khi chuyển từ FaceNet+SVM sang ArcFace, và bất cứ lúc nào muốn dọn
kho cho sạch. Ảnh lấy qua Backend nên Backend phải đang chạy.

    python scripts/rebuild_face_bank.py            # dựng lại
    python scripts/rebuild_face_bank.py --dry-run  # chỉ xem sẽ ra sao

Kho cũ (face_bank.npz, của FaceNet) KHÔNG bị xoá — hai không gian đặc trưng khác
nhau nên không chuyển đổi được, nhưng giữ lại thì còn đường quay về.
"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from dotenv import load_dotenv

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
load_dotenv(os.path.join(ROOT, "modules", ".env"))

import numpy as np  # noqa: E402

from modules.storage import face_training  # noqa: E402
from modules.multi_task import face_identity  # noqa: E402

DRY = "--dry-run" in sys.argv


def main():
    print("=" * 72)
    print("DỰNG LẠI KHO KHUÔN MẶT — ArcFace")
    print("=" * 72)

    people = face_training.fetch_people()
    print(f"\nCSDL có {len(people)} người.\n")

    rows = []
    embeddings = np.empty((0, 512), dtype=np.float32)
    labels, sources = np.array([]), np.array([])

    for person_id, name in sorted(people.items(), key=lambda kv: kv[1]):
        pairs = face_training.fetch_images(person_id)
        vectors, used, failed = [], [], 0
        for image_id, url in pairs:
            v = face_training.embed_url(url)
            if v is None:
                failed += 1
                continue
            vectors.append(v)
            used.append(image_id)

        enough = len(vectors) >= face_training.MIN_IMAGES
        rows.append((name, len(pairs), len(vectors), failed, enough))
        mark = "✓" if enough else "✗"
        print(f"  {mark} {name:26s} {len(pairs):3d} ảnh -> {len(vectors):3d} dùng được"
              + (f", {failed} không thấy mặt" if failed else "")
              + ("" if enough else f"  (cần ≥ {face_training.MIN_IMAGES}, BỎ QUA)"))

        if enough and not DRY:
            new = np.asarray(vectors, dtype=np.float32)
            embeddings = np.vstack([embeddings, new]) if len(embeddings) else new
            labels = np.concatenate([labels, np.array([name] * len(vectors))])
            sources = np.concatenate([sources, np.array(used)])

    kept = [r for r in rows if r[4]]
    dropped = [r for r in rows if not r[4]]

    print("\n" + "-" * 72)
    print(f"Vào kho : {len(kept)} người, {sum(r[2] for r in kept)} ảnh")
    if dropped:
        print(f"Bỏ ngoài: {len(dropped)} người — {', '.join(r[0] for r in dropped)}")
        print("          (chưa đủ ảnh; chụp thêm rồi chạy lại)")

    if DRY:
        print("\n--dry-run: không ghi gì cả.")
        return 0

    if not len(labels):
        print("\n❌ Không có người nào đủ ảnh. Kho sẽ rỗng — dừng lại, không ghi.")
        return 1

    result = face_training._install(embeddings, labels, sources)
    print(f"\n✅ Đã ghi kho: {result['people']} người, {result['samples']} vector "
          f"({result['fit_seconds']}s)")
    if result.get("backup"):
        print(f"   Bản cũ giữ tại {os.path.basename(result['backup'])}")

    # Kiểm lại ngay bằng chính kho vừa ghi: mỗi vector phải khớp về đúng chủ của
    # nó. Đây là phép thử tối thiểu — sai ở đây là kho hỏng.
    store = face_identity.get_store()
    ok = sum(1 for v, want in zip(embeddings, labels) if store.match(v)[0] == want)
    print(f"   Tự kiểm: {ok}/{len(labels)} vector khớp đúng chủ")
    return 0


if __name__ == "__main__":
    sys.exit(main())
