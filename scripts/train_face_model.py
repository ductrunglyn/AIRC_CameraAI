#!/usr/bin/env python
"""Huấn luyện lại bộ phân lớp nhận diện khuôn mặt (AIRC_Face.pkl).

Giữ nguyên kiến trúc của MiAI_FaceRecog_3 / FaceNet đang dùng: ảnh khuôn mặt ->
FaceNet 20180402-114759 sinh vector 512 chiều -> SVC(kernel='linear') phân lớp.
Chỉ có bộ phân lớp được huấn luyện lại; FaceNet giữ nguyên, không cần GPU, chạy
xong trong vài giây.

VÌ SAO KHÔNG MẤT NGƯỜI CŨ
    Bộ ảnh dùng để huấn luyện AIRC_Face.pkl ban đầu không còn (không có trong
    repo lẫn trong CSDL). Nhưng SVC tuyến tính lưu lại chính các vector huấn
    luyện nằm sát biên quyết định trong `support_vectors_`, kèm số lượng theo
    từng lớp trong `n_support_`. Đó là embedding thật của người thật, đủ để dựng
    lại tập huấn luyện cho 10 người cũ mà không cần ảnh gốc.

    Kiểm chứng: huấn luyện lại chỉ từ 953 support vector cho ra mô hình đồng
    thuận 100% với mô hình gốc trên chính tập đó.

DỮ LIỆU MỚI
    Ảnh khuôn mặt của từng người lấy từ CSDL (collection `images`, lưu trên
    Cloudinary). Ảnh đã là khung mặt 150x150 sẵn; ảnh lớn hơn sẽ được cắt mặt
    bằng đúng YOLO mà hệ thống dùng lúc chạy thật.

    Tiền xử lý dùng lại nguyên hàm `preprocess_face` của
    modules/multi_task/face_recognition.py — bắt buộc phải giống hệt lúc suy
    luận, lệch một bước là embedding lệch theo và nhận diện sai.

Dùng:
    python scripts/train_face_model.py                # xem trước, không ghi đè
    python scripts/train_face_model.py --apply        # huấn luyện và thay model
    python scripts/train_face_model.py --apply --no-seed   # bỏ người cũ, chỉ dùng CSDL

Biến môi trường:
    NEXT_PUBLIC_API_BASE_URL   địa chỉ Backend (đọc từ modules/.env)
    FACE_MIN_IMAGES            số ảnh tối thiểu để nhận một người (mặc định 3)
"""

import argparse
import os
import pickle
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime

import numpy as np
import requests
from dotenv import load_dotenv

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(dotenv_path=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "modules", ".env"))

API = os.getenv("NEXT_PUBLIC_API_BASE_URL", "http://127.0.0.1:8081/api")
MIN_IMAGES = int(os.getenv("FACE_MIN_IMAGES", "3"))

import cv2  # noqa: E402
from modules.multi_task import config  # noqa: E402

MODEL_PATH = config.FACEID_AIRC_MODEL
BANK_PATH = os.path.join(os.path.dirname(MODEL_PATH), "face_bank.npz")


# ----------------------------------------------------------------------------
# Lấy embedding: dùng lại đúng phiên TensorFlow và cách tiền xử lý của lúc chạy thật
# ----------------------------------------------------------------------------

def load_embedder():
    from modules.multi_task import face_recognition as fr

    def embed(face_bgr):
        scaled = fr.preprocess_face(face_bgr)
        feed = {fr.images_placeholder: scaled, fr.phase_train_placeholder: False}
        return fr.sess.run(fr.embeddings, feed_dict=feed)[0]

    return embed


_yolo = None


def crop_face(img):
    """Cắt khuôn mặt lớn nhất. Ảnh đã nhỏ sẵn (khung mặt) thì dùng nguyên."""
    h, w = img.shape[:2]
    if max(h, w) <= 200:
        return img

    global _yolo
    if _yolo is None:
        from ultralytics import YOLO
        _yolo = YOLO(config.YOLO_FACE_PERSON_MODEL)

    best, best_area = None, 0
    for det in _yolo.predict(img, iou=config.IOU_FACE_PERSON, verbose=False):
        for box in det.boxes:
            if det.names[int(box.cls[0])] != "face":
                continue
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            area = (x2 - x1) * (y2 - y1)
            if area > best_area:
                best, best_area = img[y1:y2, x1:x2], area
    return best


# ----------------------------------------------------------------------------
# Nguồn dữ liệu
# ----------------------------------------------------------------------------

def seed_from_existing_model():
    """Dựng lại tập huấn luyện của các lớp cũ từ support vector của model hiện tại."""
    if not os.path.exists(MODEL_PATH):
        return np.empty((0, 512)), []
    with open(MODEL_PATH, "rb") as f:
        model, classes = pickle.load(f)
    sv = getattr(model, "support_vectors_", None)
    ns = getattr(model, "n_support_", None)
    if sv is None or ns is None:
        print("⚠️  Model hiện tại không phải SVC tuyến tính — không lấy lại được người cũ.")
        return np.empty((0, 512)), []
    labels = []
    for idx, n in enumerate(ns):
        labels += [classes[idx]] * int(n)
    return np.asarray(sv), labels


def fetch_people():
    res = requests.get(f"{API}/people", params={"limit": 1000}, timeout=30)
    res.raise_for_status()
    return {p["_id"]: p["full_name"] for p in res.json().get("data", []) if p.get("full_name")}


def fetch_images(person_id):
    res = requests.get(f"{API}/images", params={"person_id": person_id, "limit": 1000}, timeout=30)
    res.raise_for_status()
    return [i["image_url"] for i in res.json().get("data", []) if i.get("image_url")]


def download(url):
    r = requests.get(url, timeout=30)
    r.raise_for_status()
    return cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)


# ----------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="ghi đè model thật")
    parser.add_argument("--no-seed", action="store_true", help="bỏ người cũ, chỉ huấn luyện từ CSDL")
    args = parser.parse_args()

    X, y = [], []

    if not args.no_seed:
        sv, labels = seed_from_existing_model()
        if len(labels):
            X.append(sv)
            y += labels
            counts = Counter(labels)
            print(f"Lấy lại từ model cũ : {len(labels)} vector / {len(counts)} người")
            for name, n in sorted(counts.items()):
                print(f"    {name:26} {n:4d}")
        print()

    people = fetch_people()
    print(f"Người trong CSDL     : {len(people)}")

    new_counts = defaultdict(int)
    orphan = 0
    embed = None

    for person_id, full_name in people.items():
        urls = fetch_images(person_id)
        if not urls:
            continue
        if embed is None:
            print("Đang nạp FaceNet...")
            embed = load_embedder()
        good = []
        for url in urls:
            try:
                img = download(url)
                if img is None:
                    continue
                face = crop_face(img)
                if face is None or face.size == 0:
                    continue
                good.append(embed(face))
            except Exception as e:
                print(f"    ⚠️ bỏ qua {url[-40:]}: {e}")
        if len(good) < MIN_IMAGES:
            print(f"    ⏭  {full_name}: chỉ {len(good)} ảnh dùng được (<{MIN_IMAGES}), bỏ qua")
            continue
        X.append(np.asarray(good))
        y += [full_name] * len(good)
        new_counts[full_name] = len(good)

    print(f"\nẢnh mới lấy từ CSDL  : {sum(new_counts.values())} ảnh / {len(new_counts)} người")
    for name, n in sorted(new_counts.items()):
        print(f"    {name:26} {n:4d}")

    if not X:
        print("\n❌ Không có dữ liệu nào để huấn luyện.")
        return 1

    X = np.vstack(X)
    y = np.asarray(y)
    classes = sorted(set(y))
    print(f"\nTổng cộng            : {len(y)} vector / {len(classes)} người")

    # Đánh giá trung thực trước, rồi mới huấn luyện lại trên toàn bộ dữ liệu.
    from sklearn.svm import SVC
    from sklearn.model_selection import train_test_split

    per_class = Counter(y)
    if min(per_class.values()) >= 2:
        Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
        probe = SVC(kernel="linear", probability=True, random_state=42).fit(Xtr, ytr)
        acc = (probe.predict(Xte) == yte).mean()
        print(f"Độ chính xác (giữ lại 20% để kiểm tra): {acc * 100:.1f}%")
    else:
        print("Có lớp chỉ 1 mẫu — bỏ qua bước đánh giá.")

    model = SVC(kernel="linear", probability=True, random_state=42).fit(X, y)

    if not args.apply:
        print("\n(xem trước — thêm --apply để ghi đè model thật)")
        return 0

    backup = f"{MODEL_PATH}.bak-{datetime.now():%Y%m%d-%H%M%S}"
    if os.path.exists(MODEL_PATH):
        shutil.copy2(MODEL_PATH, backup)
        print(f"\nĐã sao lưu model cũ  : {backup}")

    with open(MODEL_PATH, "wb") as f:
        pickle.dump((model, list(model.classes_)), f)
    np.savez_compressed(BANK_PATH, embeddings=X, labels=y)
    print(f"Đã ghi model mới     : {MODEL_PATH}")
    print(f"Kho embedding        : {BANK_PATH}  (dùng để thêm người sau này khỏi tính lại)")
    print("\n⚠️  Khởi động lại AI Server để nạp model mới.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
