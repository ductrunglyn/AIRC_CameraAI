"""Ghi danh khuôn mặt: biến ảnh trong CSDL thành kho đặc trưng để nhận diện.

Ý tưởng vẫn như cũ — tách việc ĐẮT (tính đặc trưng cho từng ảnh) khỏi việc RẺ
(dựng lại bảng tra) — nhưng bộ máy bên dưới đã đổi hẳn.

ĐỔI TỪ FaceNet + SVM SANG ArcFace + so cosine
---------------------------------------------
Bộ cũ: YOLO cắt mặt -> FaceNet 20180402 (160x160) -> SVC(probability=True).
Bộ mới: SCRFD (kèm 5 điểm mốc) -> căn chỉnh -> ArcFace (112x112) -> so cosine
với tâm mỗi người. Lý do và số liệu đo nằm trong modules/multi_task/face_engine.py
và face_identity.py; tóm tắt: đúng 86/86 so với 59/92 của bộ cũ, và còn nhanh
hơn 4 lần.

HAI KHÔNG GIAN ĐẶC TRƯNG KHÔNG TRỘN ĐƯỢC
-----------------------------------------
Vector FaceNet và vector ArcFace đều 512 chiều nhưng KHÔNG cùng ý nghĩa — không
có phép nào đổi qua lại. Kho cũ (face_bank.npz) vì thế phải bỏ, không chuyển
được. Nặng nhất là 941 trong 1033 vector cũ vốn khôi phục từ support_vectors_
của model đời đầu, tức là không còn ảnh gốc để tính lại.

Đo ngày 17/8 cho thấy giữ kho cũ cũng chẳng tiếc: lấy ảnh thật của một người so
với tâm legacy của CHÍNH họ được 0,219, trong khi so với tâm legacy của người
khác lại được 0,338 — dữ liệu đã hỏng tới mức người ta gần "người khác" hơn gần
chính mình. Ai chỉ còn trong kho cũ mà không còn ảnh trong CSDL thì phải chụp
lại; kho mới chỉ dựng từ ảnh thật, và mỗi vector đều truy được về ảnh sinh ra nó.
"""

import os
import shutil
import threading
import time
from collections import Counter
from datetime import datetime

import cv2
import numpy as np
import requests

from ..multi_task import config
from ..multi_task import face_identity

BANK_PATH = face_identity.BANK_PATH

# Kho của bộ cũ. Chỉ để đối chiếu; không nạp vào chỗ nào nữa.
LEGACY_BANK = os.path.join(os.path.dirname(BANK_PATH), "face_bank.npz")

API_BASE_URL = os.getenv("NEXT_PUBLIC_API_BASE_URL")

# Số ảnh dùng được tối thiểu để nhận một người vào kho. Hạ từ 8 xuống 5: ArcFace
# tách người tốt hơn hẳn nên không cần nhiều mẫu như trước, và ở mức 8 thì hai
# người đang có trong CSDL (6 và 5 ảnh) bị loại oan.
MIN_IMAGES = int(os.environ.get("FACE_MIN_IMAGES", "5"))

_train_lock = threading.Lock()

_status = {
    "training": False,
    "last_result": None,
    "last_at": None,
}


# ---------------------------------------------------------------------------
# Kho đặc trưng
# ---------------------------------------------------------------------------

def load_bank():
    """(embeddings, labels, sources). Chưa có kho thì trả về ba mảng rỗng."""
    if not os.path.exists(BANK_PATH):
        return np.empty((0, 512), dtype=np.float32), np.array([]), np.array([])
    data = np.load(BANK_PATH, allow_pickle=True)
    return (data["embeddings"].astype(np.float32),
            data["labels"].astype(str),
            data["sources"].astype(str))


def save_bank(embeddings, labels, sources):
    os.makedirs(os.path.dirname(BANK_PATH), exist_ok=True)
    np.savez_compressed(BANK_PATH, embeddings=embeddings, labels=labels, sources=sources)


def bank_summary():
    embeddings, labels, sources = load_bank()
    counts = Counter(labels.tolist())
    store = face_identity.get_store()
    active = {p["name"] for p in store.summary()["people"]}
    return {
        "people": [
            {"name": n, "samples": c, "active": n in active}
            for n, c in sorted(counts.items())
        ],
        "total_samples": int(len(labels)),
        # Giữ tên trường cũ để giao diện không phải sửa; giờ luôn bằng 0 vì kho
        # mới chỉ nhận vector tính từ ảnh có thật.
        "legacy_samples": 0,
        "engine": "arcface",
        "model_path": BANK_PATH,
        "model_updated_at": (
            datetime.fromtimestamp(os.path.getmtime(BANK_PATH)).isoformat(timespec="seconds")
            if os.path.exists(BANK_PATH) else None
        ),
        "threshold": face_identity.MATCH_THRESHOLD,
        "min_images": MIN_IMAGES,
        **_status,
    }


# ---------------------------------------------------------------------------
# Trích đặc trưng — phải giống HỆT lúc suy luận
# ---------------------------------------------------------------------------

def embed_url(url):
    """Tải một ảnh và trả về vector đặc trưng, hoặc None nếu không dùng được."""
    from ..multi_task.face_engine import get_engine

    try:
        res = requests.get(url, timeout=30)
        res.raise_for_status()
        img = cv2.imdecode(np.frombuffer(res.content, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            return None
        return embed_image(img)
    except Exception as e:
        print(f"⚠️ Không xử lý được ảnh {url[-48:]}: {e}")
        return None


def embed_image(img):
    """Vector đặc trưng của khuôn mặt lớn nhất trong ảnh, hoặc None.

    Ảnh ghi danh thường đã là khung mặt cắt sát, mặt phủ gần kín khung. SCRFD
    được huấn luyện để tìm mặt NẰM TRONG một cảnh nên gặp kiểu ảnh đó thì trả về
    rỗng — đo thực tế: 0/20 ảnh. Độn viền để mặt chỉ còn chiếm khoảng một phần tư
    khung là tìm ra 20/20. Viền nhân bản mép (không phải nền đen) để không tạo ra
    cạnh giả đánh lừa bộ phát hiện.
    """
    from ..multi_task.face_engine import get_engine

    engine = get_engine()
    vector = engine.embed_image(img)
    if vector is not None:
        return vector

    border = int(max(img.shape[:2]) * 0.5)
    padded = cv2.copyMakeBorder(img, border, border, border, border, cv2.BORDER_REPLICATE)
    return engine.embed_image(padded)


# ---------------------------------------------------------------------------
# Lấy dữ liệu từ Backend
# ---------------------------------------------------------------------------

def fetch_people():
    res = requests.get(f"{API_BASE_URL}/people", params={"limit": 1000}, timeout=30)
    res.raise_for_status()
    return {p["_id"]: p["full_name"] for p in res.json().get("data", []) if p.get("full_name")}


def fetch_images(person_id):
    """[(image_id, url)] của một người."""
    res = requests.get(f"{API_BASE_URL}/images", params={"person_id": person_id, "limit": 1000}, timeout=30)
    res.raise_for_status()
    return [(i["_id"], i["image_url"]) for i in res.json().get("data", []) if i.get("image_url")]


# ---------------------------------------------------------------------------
# Ghi kho + nạp nóng
# ---------------------------------------------------------------------------

def _install(embeddings, labels, sources):
    """Ghi kho ra file rồi nạp vào tiến trình đang chạy.

    Không còn bước "khớp bộ phân lớp" nào cả: nhận diện giờ là so cosine với tâm
    mỗi người, mà tâm thì tính thẳng từ kho lúc nạp. Thêm một người chỉ tốn đúng
    thời gian tính đặc trưng cho ảnh của họ.
    """
    started = time.time()

    backup = None
    if os.path.exists(BANK_PATH):
        backup = f"{BANK_PATH}.bak-{datetime.now():%Y%m%d-%H%M%S}"
        shutil.copy2(BANK_PATH, backup)

    save_bank(embeddings, labels, sources)
    summary = face_identity.reload_store()

    return {
        "people": summary["total_people"],
        "samples": int(len(labels)),
        "fit_seconds": round(time.time() - started, 2),
        "backup": backup,
    }


def reload_model():
    """Nạp lại kho vào tiến trình đang chạy, không cần khởi động lại."""
    summary = face_identity.reload_store()
    return [p["name"] for p in summary["people"]]


# ---------------------------------------------------------------------------
# Hai chế độ ghi danh
# ---------------------------------------------------------------------------

def enroll_person(person_id=None, full_name=None):
    """GHI DANH THÊM — chỉ tính đặc trưng cho ảnh MỚI của một người.

    Đặc trưng của mọi người khác lấy thẳng từ kho, không tải lại ảnh. Ảnh nào đã
    có trong kho (theo `sources`) cũng được bỏ qua.
    """
    if _train_lock.locked():
        return {"status": "busy", "detail": "Đang có một lượt ghi danh khác chạy."}

    with _train_lock:
        _status["training"] = True
        try:
            people = fetch_people()
            if person_id is None:
                matches = [pid for pid, name in people.items() if name == full_name]
                if not matches:
                    return {"status": "error", "detail": f"Không tìm thấy người tên '{full_name}' trong CSDL."}
                person_id = matches[0]
            name = full_name or people.get(person_id)
            if not name:
                return {"status": "error", "detail": f"Không tìm thấy người có id {person_id}."}

            embeddings, labels, sources = load_bank()
            known = set(sources.tolist())

            pairs = fetch_images(person_id)
            fresh = [(iid, url) for iid, url in pairs if iid not in known]

            vectors, used = [], []
            for image_id, url in fresh:
                vector = embed_url(url)
                if vector is not None:
                    vectors.append(vector)
                    used.append(image_id)

            already = int((labels == name).sum()) if len(labels) else 0
            total = already + len(vectors)
            if total < MIN_IMAGES:
                return {
                    "status": "insufficient",
                    "detail": f"{name} mới có {total} ảnh dùng được, cần tối thiểu {MIN_IMAGES}.",
                    "usable": total,
                    "required": MIN_IMAGES,
                }

            if vectors:
                new = np.asarray(vectors, dtype=np.float32)
                embeddings = np.vstack([embeddings, new]) if len(embeddings) else new
                labels = np.concatenate([labels, np.array([name] * len(vectors))])
                sources = np.concatenate([sources, np.array(used)])

            result = _install(embeddings, labels, sources)
            result.update({
                "status": "ok",
                "person": name,
                "new_images": len(vectors),
                "skipped_images": len(pairs) - len(fresh),
                "samples_for_person": total,
            })
            _status["last_result"] = result
            _status["last_at"] = datetime.now().isoformat(timespec="seconds")
            return result
        finally:
            _status["training"] = False


def retrain_all(drop_legacy=False):
    """DỰNG LẠI TOÀN BỘ — tính lại đặc trưng cho mọi ảnh của mọi người trong CSDL.

    `drop_legacy` giữ lại chỉ để giao diện cũ gọi không lỗi; kho mới không có
    khái niệm dữ liệu legacy nên tham số này không còn tác dụng gì.
    """
    if _train_lock.locked():
        return {"status": "busy", "detail": "Đang có một lượt ghi danh khác chạy."}

    with _train_lock:
        _status["training"] = True
        try:
            embeddings = np.empty((0, 512), dtype=np.float32)
            labels = np.array([])
            sources = np.array([])

            people = fetch_people()
            report = []
            for person_id, name in people.items():
                pairs = fetch_images(person_id)
                vectors, used = [], []
                for image_id, url in pairs:
                    vector = embed_url(url)
                    if vector is not None:
                        vectors.append(vector)
                        used.append(image_id)

                if len(vectors) < MIN_IMAGES:
                    report.append({
                        "person": name,
                        "images": len(vectors),
                        "skipped": True,
                        "reason": f"cần ít nhất {MIN_IMAGES} ảnh dùng được",
                    })
                    continue

                new = np.asarray(vectors, dtype=np.float32)
                embeddings = np.vstack([embeddings, new]) if len(embeddings) else new
                labels = np.concatenate([labels, np.array([name] * len(vectors))])
                sources = np.concatenate([sources, np.array(used)])
                report.append({"person": name, "images": len(vectors), "skipped": False})

            result = _install(embeddings, labels, sources)
            result.update({"status": "ok", "detail": report})
            _status["last_result"] = result
            _status["last_at"] = datetime.now().isoformat(timespec="seconds")
            return result
        finally:
            _status["training"] = False


def forget_person(full_name):
    """Gỡ một người khỏi kho: xoá mọi vector của họ rồi nạp lại."""
    if _train_lock.locked():
        return {"status": "busy", "detail": "Đang có một lượt ghi danh khác chạy."}

    with _train_lock:
        _status["training"] = True
        try:
            embeddings, labels, sources = load_bank()
            keep = labels != full_name
            removed = int((~keep).sum())
            if not removed:
                return {"status": "error", "detail": f"Không có dữ liệu nào của '{full_name}' trong kho."}
            result = _install(embeddings[keep], labels[keep], sources[keep])
            result.update({"status": "ok", "person": full_name, "removed_samples": removed})
            return result
        finally:
            _status["training"] = False
