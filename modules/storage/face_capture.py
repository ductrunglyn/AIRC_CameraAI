"""Lấy ảnh khuôn mặt để huấn luyện, từ video hoặc từ camera của hệ thống.

Đầu vào để huấn luyện là VIDEO, không phải ảnh chụp rời. Việc chụp đủ 5 góc mặt
ở giao diện chỉ là cách kiểm tra rằng đoạn video vừa quay đã đủ đa dạng góc —
xong 5 góc nghĩa là quay đủ. Còn khuôn mặt thật đưa vào mô hình thì tách ra từ
chính đoạn video đó bằng YOLO, giống hệt cách nhận diện lúc chạy thật.

Hai điểm khiến dữ liệu sạch hơn hẳn chụp tay:

  * Cắt bằng ĐÚNG YOLO của lúc suy luận, nên khung mặt lấy ra giống khung mặt mà
    mô hình sẽ gặp khi chạy — không lệch cách cắt giữa lúc học và lúc dùng.
  * Lọc trùng bằng khoảng cách embedding. Quay 8 giây ở 25 fps ra 200 khung, mà
    phần lớn gần như giống hệt nhau. Giữ lại toàn bộ chỉ làm SVM nghiêng về những
    tư thế xuất hiện nhiều, nên chỉ giữ những khung ĐỦ KHÁC nhau.
"""

import os
import tempfile
import threading
import time
import uuid

import cv2
import numpy as np
import requests

from .. import resolve_torch_device
from ..multi_task import config
from . import face_training

API_BASE_URL = os.getenv("NEXT_PUBLIC_API_BASE_URL")

# Hai khuôn mặt có tích vô hướng lớn hơn ngưỡng này coi như cùng một tư thế.
# Embedding FaceNet đã chuẩn hoá L2 nên tích vô hướng chính là cosine.
SIMILARITY_LIMIT = float(os.environ.get("FACE_SIMILARITY_LIMIT", "0.92"))

# Số khuôn mặt tối đa giữ lại từ một video. Nhiều hơn cũng không thêm thông tin.
MAX_FACES = int(os.environ.get("FACE_MAX_PER_VIDEO", "40"))

# Bỏ khung mặt quá nhỏ — phóng to lên 150x150 sẽ vỡ, embedding kém tin cậy.
MIN_FACE_PX = int(os.environ.get("FACE_MIN_PIXELS", "60"))

# Khung mặt cách mép khung hình ít hơn chừng này điểm ảnh = mặt bị cắt dở.
#
# Lỗi thật ngày 29/9/2026: Ly Van Khanh ngẩng đầu sát mép trên lúc quay, một ảnh
# vào bộ huấn luyện chỉ còn cằm, miệng và mũi — mắt nằm ngoài khung. Ảnh đó giống
# chính anh ấy có 0,35, dưới ngưỡng nhận 0,40: không những vô ích mà còn kéo lệch
# tâm nhận diện. Từ khi chỉ quay dải dọc 9:16 ở giữa, mép trái/phải gần mặt hơn
# hẳn nên loại ảnh này càng dễ lọt.
EDGE_MARGIN_PX = int(os.environ.get("FACE_EDGE_MARGIN", "3"))

_yolo = None
_thiet_bi = None

# Tách mặt NỐI TIẾP, từng video một. Từ 29/9/2026 việc tách chạy ngầm sau khi quay,
# nên admin có thể quay liền mười người và mười video cùng đổ về. Chạy song song
# thì cả mười tranh nhau một mô hình YOLO và CPU, người nào cũng chậm, còn camera
# đang nhận diện thật thì bị bỏ đói. Xếp hàng thì người quay trước xong trước.
_xu_ly_lock = threading.Lock()


def _detect_faces(frame):
    """Tìm khung khuôn mặt trong một khung hình.

    `resolve_torch_device` PHẢI nhập ở đầu tệp, không được nhập trong thân hàm.
    Bản trước đặt câu `from modules import resolve_torch_device` bên trong nhánh
    `if _yolo is None`. Python nhìn thấy một phép gán tên trong thân hàm là coi
    tên đó CỤC BỘ cho cả hàm, kể cả ở những dòng chạy trước nhánh ấy. Hệ quả:
    lần gọi ĐẦU TIÊN chạy tốt (nhánh import có chạy), mọi lần sau `_yolo` đã có
    nên nhánh bị bỏ qua, và dòng predict phía dưới đụng vào một biến cục bộ chưa
    được gán:

        cannot access local variable 'resolve_torch_device'
        where it is not associated with a value

    Ra ngoài là 422 "Không xử lý được video", nên nhìn cứ như lỗi định dạng video
    — thực ra video hoàn toàn bình thường, chỉ là tải lên lần thứ hai trở đi sau
    mỗi lần khởi động lại AI Server.
    """
    global _yolo, _thiet_bi
    if _yolo is None:
        from ultralytics import YOLO
        # Nói rõ thiết bị thay vì để Ultralytics tự đoán: tách mặt từ video nộp lên
        # phải chạy đúng thiết bị như lúc suy luận thật, nếu không khung mặt lấy ra
        # có thể lệch so với khung mặt mà mô hình thấy khi chạy trực tiếp.
        _thiet_bi = resolve_torch_device()
        _yolo = YOLO(config.YOLO_FACE_PERSON_MODEL).to(_thiet_bi)

    boxes = []
    for det in _yolo.predict(frame, iou=config.IOU_FACE_PERSON, device=_thiet_bi, verbose=False):
        for box in det.boxes:
            if det.names[int(box.cls[0])] != "face":
                continue
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            boxes.append((x1, y1, x2, y2))
    return boxes


# ---------------------------------------------------------------------------
# CHỈ GIỮ MẶT CỦA ĐÚNG NGƯỜI CẦN THÊM
#
# Bản trước giữ MỌI khuôn mặt YOLO thấy trong video. Ngày 29/9/2026 một lượt quay
# cho Phan Van Nghia có hai người khác đứng trong khung hình, và cả 6 ảnh đưa vào
# bộ ảnh của Nghia đều là mặt của Do Thi Chung và Nguyen Van Trung — không có
# Nghia lấy một lần. Model học sai, gọi nhầm tên giữa ba người.
#
# Vì sao "giữ người xuất hiện nhiều nhất" là KHÔNG ĐỦ: chính video đó có Chung và
# Trung xuất hiện ngang nhau (6 khung, mỗi khung cả hai). Lọc theo số đông sẽ giữ
# 6 mặt của Chung rồi vẫn gán cho Nghia. Nên có hai tầng:
#
#   1. Gom các mặt trong video thành từng NGƯỜI (cosine ArcFace).
#   2. Đối chiếu từng người với kho để chọn đúng người cần thêm:
#        - người cần thêm đã có trong kho -> lấy cụm khớp với chính họ; không cụm
#          nào khớp thì từ chối cả video.
#        - người mới -> bỏ mọi cụm khớp với một người KHÁC đã có trong kho; còn
#          đúng một người lạ thì lấy, còn nhiều người lạ ngang nhau thì từ chối
#          (không đoán bừa ai là người cần thêm).
#
# Số đo trên 6 video ghi danh thật: mặt cùng một người so với tâm của họ đạt
# 0,48–0,97; mặt hai người khác nhau đứng chung khung chỉ 0,13–0,17. Ngưỡng 0,35
# nằm giữa khoảng trống đó.
# ---------------------------------------------------------------------------

# Cosine tối thiểu với tâm cụm để coi là cùng một người.
SAME_PERSON_MIN = float(os.environ.get("FACE_SAME_PERSON_MIN", "0.35"))

# Người lạ đứng thứ hai mà xuất hiện nhiều cỡ này so với người đứng đầu thì coi là
# không phân biệt được ai là người cần thêm.
AMBIGUOUS_RATIO = float(os.environ.get("FACE_AMBIGUOUS_RATIO", "0.5"))

# Cụm ít hơn chừng này mặt là nhiễu (mặt thoáng qua, nhận nhầm), không xét.
MIN_CLUSTER = 2

# Giới hạn số mặt quét trong một video — video tải lên dài vài phút mà quét hết
# thì tốn thời gian vô ích. 600 mặt ở 5 khung/giây là khoảng 2 phút.
MAX_CANDIDATES = 600


class VideoBiTuChoi(ValueError):
    """Video không dùng được để huấn luyện — thông điệp là lời giải thích cho admin."""


def _gom_cum(vectors):
    """Chia các vector (đã chuẩn hoá) thành từng người. Trả list mảng chỉ số, cụm lớn trước."""
    n = len(vectors)
    con = np.ones(n, dtype=bool)
    sim = vectors @ vectors.T
    cums = []
    while con.any():
        idx = np.flatnonzero(con)
        # Hạt giống là mặt có nhiều "hàng xóm" giống nó nhất trong phần còn lại —
        # tức nằm giữa cụm dày nhất, không phải một mặt nghiêng lẻ loi ở rìa.
        hang_xom = (sim[np.ix_(idx, idx)] >= SAME_PERSON_MIN).sum(1)
        seed = idx[int(np.argmax(hang_xom))]
        tam = vectors[seed]
        for _ in range(3):
            thanh_vien = idx[(vectors[idx] @ tam) >= SAME_PERSON_MIN]
            tam = vectors[thanh_vien].mean(0)
            tam = tam / (np.linalg.norm(tam) + 1e-10)
        thanh_vien = idx[(vectors[idx] @ tam) >= SAME_PERSON_MIN]
        if not len(thanh_vien):
            thanh_vien = np.array([seed])
        cums.append(thanh_vien)
        con[thanh_vien] = False
    return sorted(cums, key=len, reverse=True)


def chon_nguoi_can_them(vectors, ten_nguoi=None, store=None):
    """Chỉ số các mặt thuộc người cần thêm. Không chọn được thì ném VideoBiTuChoi.

    `ten_nguoi` là họ tên người đang được thêm (nhãn trong kho là họ tên).
    """
    vectors = np.asarray(vectors, dtype=np.float32)
    vectors = vectors / (np.linalg.norm(vectors, axis=1, keepdims=True) + 1e-10)

    cums = [c for c in _gom_cum(vectors) if len(c) >= MIN_CLUSTER]
    if not cums:
        raise VideoBiTuChoi("Không có khuôn mặt nào xuất hiện đủ lâu trong video.")

    # Mỗi cụm là ai trong kho (None = người chưa có trong hệ thống).
    nhan = []
    for c in cums:
        tam = vectors[c].mean(0)
        nhan.append(store.match(tam)[0] if store is not None else None)

    if ten_nguoi and store is not None and ten_nguoi in store.names:
        dung = [c for c, t in zip(cums, nhan) if t == ten_nguoi]
        if not dung:
            khac = sorted({t for t in nhan if t})
            raise VideoBiTuChoi(
                f"Không thấy khuôn mặt của {ten_nguoi} trong video"
                + (f" — mặt trong video là của {', '.join(khac)}." if khac else ".")
                + " Hãy quay lại, chỉ để đúng người đó trong khung hình."
            )
        return dung[0]

    la = [c for c, t in zip(cums, nhan) if t is None]
    if not la:
        khac = sorted({t for t in nhan if t})
        raise VideoBiTuChoi(
            f"Khuôn mặt trong video là của {', '.join(khac)} — người đã có trong hệ thống, "
            f"không phải {ten_nguoi or 'người đang thêm'}. Hãy quay lại, chỉ để đúng người cần thêm trong khung hình."
        )
    if len(la) > 1 and len(la[1]) >= AMBIGUOUS_RATIO * len(la[0]):
        raise VideoBiTuChoi(
            f"Video có {len(la)} người lạ xuất hiện gần như ngang nhau, không xác định được ai là người cần thêm. "
            "Hãy quay lại, chỉ để một người trong khung hình."
        )
    return la[0]


def _ten_nguoi(person_id):
    """Họ tên của người đang được thêm, để đối chiếu với kho. Lỗi thì None."""
    if not person_id:
        return None
    try:
        res = requests.get(f"{API_BASE_URL}/people/{person_id}", timeout=15)
        res.raise_for_status()
        return (res.json().get("data") or {}).get("full_name")
    except Exception as e:
        print(f"⚠️ Không lấy được tên người {person_id}: {e}")
        return None


def extract_faces(video_path, max_faces=MAX_FACES, person_id=None):
    """Tách các khuôn mặt ĐỦ KHÁC NHAU của ĐÚNG người cần thêm. Trả về list ảnh BGR.

    Mặt của người khác lọt vào khung hình bị bỏ; video không xác định được người
    cần thêm thì ném VideoBiTuChoi (xem ghi chú ở trên).
    """
    from ..multi_task import face_identity

    cap = cv2.VideoCapture(video_path, cv2.CAP_FFMPEG)
    if not cap.isOpened():
        raise ValueError(f"Không mở được video: {video_path}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)

    # Duyệt khoảng 5 khung mỗi giây là đủ; đọc hết mọi khung chỉ tốn thời gian.
    step = max(1, int(round(fps / 5)))

    # Quét HẾT video trước rồi mới chọn — phải thấy toàn bộ các mặt thì mới biết
    # ai là ai. Bản cũ lọc trùng ngay khi quét và dừng khi đủ số mặt.
    cand_faces, cand_vectors = [], []
    index = 0
    scanned = 0

    # ĐẾM TỪNG LÝ DO LOẠI. Bản trước chỉ in ra số khuôn mặt giữ được, nên khi con
    # số đó là 0 thì không có cách nào biết vì sao: video không có ai, mặt quá
    # nhỏ, hay tính đặc trưng hỏng? Người dùng chỉ thấy 422 "Không tìm thấy khuôn
    # mặt nào trong video" và tưởng video của mình sai định dạng.
    thay = 0        # tổng số khung mặt YOLO tìm được
    qua_nho = 0     # bị loại vì nhỏ hơn MIN_FACE_PX
    sat_mep = 0     # bị loại vì chạm mép khung hình — mặt bị cắt dở
    hong_vector = 0 # không tính được đặc trưng
    trung_tu_the = 0

    while len(cand_faces) < MAX_CANDIDATES:
        ok, frame = cap.read()
        if not ok:
            break
        index += 1
        if index % step:
            continue
        scanned += 1

        fh, fw = frame.shape[:2]
        for (x1, y1, x2, y2) in _detect_faces(frame):
            thay += 1
            if min(x2 - x1, y2 - y1) < MIN_FACE_PX:
                qua_nho += 1
                continue
            if (x1 < EDGE_MARGIN_PX or y1 < EDGE_MARGIN_PX
                    or x2 > fw - EDGE_MARGIN_PX or y2 > fh - EDGE_MARGIN_PX):
                sat_mep += 1
                continue
            face = frame[max(0, y1):y2, max(0, x1):x2]
            if face.size == 0:
                hong_vector += 1
                continue
            # embed_image, KHÔNG PHẢI _embed.
            #
            # `_embed` là tên từ thời FaceNet, đã biến mất trong đợt chuyển sang
            # ArcFace mà chỗ gọi này bị bỏ sót. Mỗi khuôn mặt ném AttributeError,
            # và `except Exception: continue` nuốt sạch — nên MỌI video tải lên
            # đều "không tìm thấy khuôn mặt nào", kể cả video quay rõ mặt.
            #
            # embed_image cũng xử lý luôn việc độn viền cho ảnh cắt sát: SCRFD
            # được huấn luyện để tìm mặt NẰM TRONG một cảnh, gặp khung mặt phủ
            # gần kín ảnh thì trả về rỗng (đo thực tế 0/20).
            try:
                vector = face_training.embed_image(face)
            except Exception as e:
                hong_vector += 1
                if hong_vector == 1:
                    print(f"⚠️ Không tính được đặc trưng khuôn mặt: {e}")
                continue
            if vector is None:
                hong_vector += 1
                continue
            cand_faces.append(face)
            cand_vectors.append(vector)

    cap.release()

    kept = []
    nguoi_khac = 0
    if cand_faces:
        ten = _ten_nguoi(person_id)
        chon = chon_nguoi_can_them(cand_vectors, ten, face_identity.get_store())
        nguoi_khac = len(cand_faces) - len(chon)

        # Lọc trùng tư thế trong số mặt của đúng người đó, theo thứ tự thời gian.
        kept_vectors = []
        for i in sorted(chon.tolist()):
            vector = cand_vectors[i]
            # Giống một khuôn mặt đã giữ -> cùng tư thế, bỏ.
            if kept_vectors and float(np.max(np.asarray(kept_vectors) @ vector)) > SIMILARITY_LIMIT:
                trung_tu_the += 1
                continue
            kept.append(cand_faces[i])
            kept_vectors.append(vector)
            if len(kept) >= max_faces:
                break

    print(f"🖼  Quét {scanned} khung (tổng {total}) -> giữ {len(kept)} khuôn mặt khác nhau"
          + (f", bỏ {sat_mep} mặt bị cắt ở mép khung" if sat_mep else "")
          + (f", bỏ {nguoi_khac} mặt không phải người cần thêm" if nguoi_khac else ""))
    if not kept:
        print(f"   ↳ YOLO thấy {thay} khung mặt: {qua_nho} nhỏ hơn {MIN_FACE_PX}px, {sat_mep} chạm mép khung, "
              f"{hong_vector} không tính được đặc trưng, {trung_tu_the} trùng tư thế.")
        if thay == 0:
            print("   ↳ Không có khung mặt nào — video có thể quay xa quá hoặc không có người.")
    return kept


# Backend khai báo uploadImage.array('images', 10) — quá 10 file trong một request
# là multer từ chối thẳng với 400. Phải chia lô.
UPLOAD_BATCH = 10


def upload_faces(person_id, faces, version=None):
    """Đẩy các khung mặt lên qua Backend để dùng chung luồng ảnh + Cloudinary sẵn có.

    Lô đầu không truyền version -> Backend tự tạo version mới; các lô sau truyền
    lại đúng version đó để tất cả rơi vào cùng một đợt thay vì đẻ ra mỗi lô một
    version.
    """
    if not faces:
        return {"uploaded": 0, "version": version}

    payloads = []
    stamp = int(time.time())
    for i, face in enumerate(faces):
        # Chuẩn hoá về đúng kích thước mà FaceNet nhận, giống ảnh chụp từ giao diện.
        resized = cv2.resize(face, (config.INPUT_IMAGE_SIZE, config.INPUT_IMAGE_SIZE), interpolation=cv2.INTER_CUBIC)
        ok, buf = cv2.imencode(".jpg", resized, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
        if ok:
            payloads.append(("images", (f"auto_{stamp}_{i}.jpg", buf.tobytes(), "image/jpeg")))

    uploaded = 0
    for start in range(0, len(payloads), UPLOAD_BATCH):
        chunk = payloads[start:start + UPLOAD_BATCH]
        data = {"version": str(version)} if version else None
        res = requests.post(f"{API_BASE_URL}/images/{person_id}/upload-image", files=chunk, data=data, timeout=180)
        res.raise_for_status()
        body = res.json()
        # Endpoint này trả phẳng {message, version, files}, không bọc trong "data".
        version = body.get("version") or version
        uploaded += len(chunk)

    return {"uploaded": uploaded, "version": version}


def faces_from_video_url(person_id, video_url, max_faces=MAX_FACES):
    """Tải video về, tách khuôn mặt, đẩy lên làm ảnh huấn luyện của người đó."""
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        path = tmp.name
        with requests.get(video_url, stream=True, timeout=180) as r:
            r.raise_for_status()
            for chunk in r.iter_content(1 << 20):
                tmp.write(chunk)
    try:
        with _xu_ly_lock:
            faces = extract_faces(path, max_faces, person_id=person_id)
            result = upload_faces(person_id, faces)
        result["faces"] = len(faces)
        return result
    finally:
        os.unlink(path)


# ---------------------------------------------------------------------------
# Phiên quay có xem trước trực tiếp
#
# Camera IP/RTSP thì trình duyệt không mở được, nên AI Server phải quay hộ. Nhưng
# người quản trị vẫn cần nhìn thấy khung hình để biết đã đủ góc mặt hay chưa —
# giống hệt khi quay bằng webcam. Vì vậy vòng quay ở đây làm hai việc một lúc:
#
#   * ghi khung hình GỐC ra file mp4  -> dữ liệu huấn luyện, sạch, không vẽ gì lên
#   * đẩy bản nén nhỏ vào Redis       -> trình duyệt xem trực tiếp và chạy face-api
#                                        lên đó để đánh dấu 5 góc mặt
#
# Cố tình KHÔNG dùng lại luồng phát của trang Watch Stream: luồng đó vẽ khung và
# nhãn đè lên khung hình, mà nét vẽ nằm đúng viền khuôn mặt. Cắt mặt từ đó để học
# sẽ khác với khung mặt sạch lúc nhận diện thật.
# ---------------------------------------------------------------------------

PREVIEW_KEY = "enroll_frame"

# Chặn cứng phía máy chủ, khớp với giới hạn 60 giây trên giao diện. Có nó thì
# trình duyệt đóng tab giữa chừng cũng không để camera chạy mãi.
MAX_SESSION_SECONDS = int(os.environ.get("FACE_SESSION_SECONDS", "60"))

# Xem trước tối đa chừng này mà không ai bấm quay (tính lại sau mỗi lượt quay).
# Hộp thoại bị bỏ đó — quên đóng, tắt trình duyệt — thì camera tự trả về luồng
# giám sát, không bị giữ mãi.
PREVIEW_MAX_SECONDS = int(os.environ.get("FACE_PREVIEW_SECONDS", "300"))

_session = {
    "active": False,        # camera đang mở (xem trước và/hoặc đang ghi)
    "recording": False,     # đã bấm quay, đang (hoặc vừa) ghi ra file
    "owner": None,          # "web" = hộp thoại trên web, "auto" = ghi danh không chạm
    "person_id": None,
    "connection_string": None,
    "path": None,
    "frames": 0,
    "opened_at": 0.0,
    "started_at": 0.0,
    "error": None,
    "size": None,           # (rộng, cao, fps) của khung SAU khi cắt
}
_session_lock = threading.RLock()
_session_stop = None
_session_thread = None
_writer = None
_writer_lock = threading.Lock()


def dai_doc_giua(width, height):
    """(x0, rộng) của dải dọc 9:16 ở GIỮA một khung hình ngang.

    Quay người mới trong khung ngang 16:9 thì người đứng cạnh, ngang hàng, cũng
    lọt vào — mặt to bằng nhau nên không có cách nào biết ai là người cần thêm.
    Chỉ giữ dải dọc ở giữa thì người đứng cạnh nằm ngoài video ngay từ đầu, và
    người được thêm chỉ cần đứng giữa camera — không phải căn chỉnh gì như oval.

    Rộng làm tròn xuống số CHẴN: bộ mã hoá video (YUV 4:2:0) không nhận bề ngang
    lẻ — 720 x 9/16 = 405 sẽ hỏng. Khung vốn đã dọc hoặc hẹp hơn thì giữ nguyên.
    """
    rong = int(height * 9 / 16) // 2 * 2
    if rong <= 0 or rong >= width:
        return 0, width
    return (width - rong) // 2 // 2 * 2, rong


def _dong_writer():
    global _writer
    with _writer_lock:
        w, _writer = _writer, None
    if w is not None:
        w.release()


def _session_loop(cap, stop_event, cat, connection_string):
    """Đọc camera liên tục: luôn đẩy khung xem trước, và ghi ra file khi đã bấm quay."""
    from .main import redis_client, encode_preview, tra_thiet_bi

    try:
        while not stop_event.is_set():
            now = time.time()
            if _session["recording"]:
                # Chặn cứng lượt quay, khớp giới hạn 60 giây trên giao diện. Chỉ
                # đóng FILE, camera vẫn mở để admin quay lại được ngay.
                if _writer is not None and now - _session["started_at"] >= MAX_SESSION_SECONDS:
                    _dong_writer()
            elif now - _session["opened_at"] >= PREVIEW_MAX_SECONDS:
                print(f"⏱  Xem trước quá {PREVIEW_MAX_SECONDS}s không ai quay — trả camera về giám sát.")
                break

            ok, frame = cap.read()
            if not ok:
                _session["error"] = "Mất kết nối camera giữa chừng."
                break
            if cat:
                # Cắt TRƯỚC khi ghi lẫn trước khi xem trước: phần bị cắt không bao giờ
                # vào video, và admin nhìn thấy đúng thứ sẽ được quay.
                x0, rong = cat
                frame = np.ascontiguousarray(frame[:, x0:x0 + rong])
            with _writer_lock:
                if _writer is not None:
                    _writer.write(frame)  # khung GỐC, chưa vẽ gì lên
                    _session["frames"] += 1
            try:
                preview = encode_preview(frame)
                if preview:
                    redis_client.set(PREVIEW_KEY, preview)
            except Exception:
                pass
    finally:
        _dong_writer()
        cap.release()
        _session["active"] = False
        tra_thiet_bi(connection_string)
        try:
            redis_client.delete(PREVIEW_KEY)
        except Exception:
            pass


def _ngat_phien():
    """Dừng vòng đọc camera và chờ nó nhả thiết bị."""
    global _session_thread
    if _session_stop:
        _session_stop.set()
    if _session_thread:
        _session_thread.join(timeout=10)
        _session_thread = None


def _xoa_file(path):
    if path and os.path.exists(path):
        os.unlink(path)


def mo_xem_truoc(person_id, connection_string, khung_doc=False, owner="web"):
    """Mở camera để XEM TRƯỚC, chưa ghi gì. Bấm quay thì gọi bat_dau_ghi().

    Tách hai bước vì admin cần thấy hình NGAY khi mở hộp thoại để nhắc người đứng
    vào giữa — trước đây phải bấm quay mới có hình, lúc đó đã muộn. Tách ra thì
    bấm quay cũng gần như tức thì: camera đã mở sẵn, khỏi chờ mở thiết bị lần nữa.
    """
    global _session_stop, _session_thread
    from .main import (
        redis_client, streaming_camera_id, normalize_source, capture_backend,
        stop_recording, giu_thiet_bi, tra_thiet_bi,
    )

    with _session_lock:
        if _session["active"]:
            if _session["owner"] != "web" or owner != "web":
                ai = "Luồng ghi danh tự động" if _session["owner"] == "auto" else "Hộp thoại lấy dữ liệu khuôn mặt"
                return {"status": "busy", "detail": f"{ai} đang dùng camera, thử lại sau ít phút."}
            if str(_session["connection_string"]) == str(connection_string) and not _session["recording"]:
                # Đúng camera này đang xem trước sẵn — dùng tiếp, không mở lại.
                _session.update({"person_id": person_id, "opened_at": time.time()})
                return {"status": "ok", "reused": True, "width": _session["size"][0], "height": _session["size"][1]}
            # Phiên web cũ bị bỏ dở (đóng tab, mở lại hộp thoại, đổi camera):
            # thay luôn. Trước đây báo "Đang có một phiên quay khác" cho tới khi
            # phiên mồ côi tự hết hạn — admin bấm mãi không mở được camera.
            _dong_writer()
            path_cu = _session["path"]
            _ngat_phien()
            _xoa_file(path_cu)
            _session.update({"recording": False, "path": None})

        # Ghi sổ GIỮ trước khi dừng luồng giám sát, để luồng canh gác không bật
        # lại nó xen vào giữa.
        giu_thiet_bi(connection_string)
        stopped_stream = False
        cam_dang_giu = streaming_camera_id(connection_string)
        if cam_dang_giu:
            stop_recording(cam_dang_giu, cho_upload=False)
            stopped_stream = True
            time.sleep(1.0)  # để thiết bị nhả hẳn trước khi mở lại

        source = normalize_source(connection_string)
        cap = cv2.VideoCapture(source, capture_backend(source))
        if not cap.isOpened():
            cap.release()
            tra_thiet_bi(connection_string)
            return {"status": "error", "detail": f"Không mở được camera: {connection_string}"}

        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = cap.get(cv2.CAP_PROP_FPS) or 25

        cat = dai_doc_giua(width, height) if khung_doc else None
        if cat and cat[1] == width:
            cat = None  # khung vốn đã dọc — không có gì để cắt
        out_w = cat[1] if cat else width

        try:
            redis_client.delete(PREVIEW_KEY)  # xoá khung cũ của phiên trước
        except Exception:
            pass

        now = time.time()
        _session.update({
            "active": True, "recording": False, "owner": owner,
            "person_id": person_id, "connection_string": connection_string,
            "path": None, "frames": 0, "opened_at": now, "started_at": 0.0,
            "error": None, "size": (out_w, height, min(fps, 25)),
        })
        _session_stop = threading.Event()
        _session_thread = threading.Thread(
            target=_session_loop, args=(cap, _session_stop, cat, connection_string), daemon=True)
        _session_thread.start()

    return {"status": "ok", "stopped_stream": stopped_stream, "width": out_w, "height": height,
            "preview_seconds": PREVIEW_MAX_SECONDS}


def bat_dau_ghi(person_id=None):
    """Bắt đầu ghi ra file trên camera ĐANG xem trước."""
    global _writer
    with _session_lock:
        if not _session["active"]:
            return {"status": "error", "detail": "Camera xem trước đã đóng. Đóng hộp thoại rồi mở lại."}
        if _session["recording"]:
            return {"status": "busy", "detail": "Đang quay rồi."}
        w, h, fps = _session["size"]
        path = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False).name
        writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
        _session.update({
            "recording": True, "path": path, "frames": 0, "started_at": time.time(),
            "person_id": person_id or _session["person_id"],
        })
        with _writer_lock:
            _writer = writer
    return {"status": "ok", "max_seconds": MAX_SESSION_SECONDS}


def start_session(person_id, connection_string, khung_doc=False, owner="auto"):
    """Mở camera và quay ngay (không qua bước xem trước).

    Luồng ghi danh không chạm dùng đường này. owner mặc định "auto" để hộp thoại
    web không thay ngang phiên của nó.
    """
    r = mo_xem_truoc(person_id, connection_string, khung_doc=khung_doc, owner=owner)
    if r.get("status") != "ok":
        return r
    b = bat_dau_ghi(person_id)
    if b.get("status") != "ok":
        return b
    return {"status": "ok", "stopped_stream": r.get("stopped_stream", False), "max_seconds": MAX_SESSION_SECONDS}


def session_status():
    now = time.time()
    rec = _session["recording"]
    return {
        "active": _session["active"],
        "recording": rec,
        "owner": _session["owner"],
        "person_id": _session["person_id"],
        "frames": _session["frames"],
        "elapsed": round(now - _session["started_at"], 1) if rec and _session["started_at"] else 0,
        "max_seconds": MAX_SESSION_SECONDS,
        "error": _session["error"],
    }


# Đoạn quay đã dừng nhưng CHƯA tách mặt: mã phiếu -> file. Trả mã phiếu chứ không
# trả đường dẫn file ra ngoài, để không ai gửi một đường dẫn tuỳ ý vào bắt máy chủ
# đọc rồi xoá.
_cho_xu_ly = {}
_cho_xu_ly_lock = threading.Lock()

# Phiếu không ai tới lấy sau chừng này (backend sập giữa chừng) thì dọn file.
PHIEU_HET_HAN = 3600


def _don_phieu_cu():
    now = time.time()
    with _cho_xu_ly_lock:
        cu = [k for k, v in _cho_xu_ly.items() if now - v["luc"] > PHIEU_HET_HAN]
        for k in cu:
            path = _cho_xu_ly.pop(k)["path"]
            if os.path.exists(path):
                os.unlink(path)


def _chot_doan_quay(path, person_id, frames, max_faces=MAX_FACES):
    """Phần CHẬM của việc lưu một đoạn quay: tách mặt, cất video, đẩy ảnh lên."""
    with _xu_ly_lock:
        try:
            faces = extract_faces(path, max_faces, person_id=person_id)
        except VideoBiTuChoi as e:
            return {"status": "error", "detail": str(e)}
        if not faces:
            return {"status": "error", "detail": "Không tìm thấy khuôn mặt nào trong đoạn vừa quay."}

        import cloudinary.uploader
        uploaded = cloudinary.uploader.upload(
            path, resource_type="video", folder="face_enrollment",
            # Chuyển sẵn sang H.264 — xem ghi chú cùng chỗ trong main.py (upload_video).
            eager=[{"video_codec": "h264", "format": "mp4"}], eager_async=True,
        )
        video_url = ((uploaded.get("eager") or [{}])[0].get("secure_url")
                     or uploaded["secure_url"].replace("/upload/", "/upload/vc_h264/"))

        result = upload_faces(person_id, faces)
    result.update({"status": "ok", "faces": len(faces), "frames": frames, "video_url": video_url})
    return result


def process_deferred(token, person_id, max_faces=MAX_FACES):
    """Tách mặt cho một đoạn quay đã dừng bằng stop_session(defer=True)."""
    _don_phieu_cu()
    with _cho_xu_ly_lock:
        phieu = _cho_xu_ly.pop(token, None)
    if not phieu:
        return {"status": "error", "detail": "Không còn đoạn quay này (đã xử lý rồi hoặc máy chủ AI vừa khởi động lại)."}
    path = phieu["path"]
    try:
        return _chot_doan_quay(path, person_id, phieu["frames"], max_faces)
    finally:
        if os.path.exists(path):
            os.unlink(path)


def stop_session(save=True, max_faces=MAX_FACES, person_id=None, defer=False, giu_xem=False):
    """Dừng quay. save=False nghĩa là huỷ (quá giờ / người dùng bấm huỷ).

    person_id truyền vào ở đây sẽ ĐÈ lên giá trị khai lúc bắt đầu quay. Luồng ghi
    danh không chạm cần điều đó: nó quay video TRƯỚC rồi mới hỏi tên, nên lúc mở
    máy quay chưa có hồ sơ nào để gắn vào. Cách khác là tạo sẵn một hồ sơ rỗng rồi
    quay — nhưng phiên bị bỏ giữa chừng sẽ để lại rác trong danh sách nhân sự.

    defer=True: chỉ dừng ghi và giữ file lại, trả về một mã phiếu ngay lập tức.
    Việc tách mặt (chậm) làm sau bằng process_deferred(mã phiếu). Hộp thoại quay
    trên web dùng đường này để admin bấm Đóng được ngay mà quay tiếp người sau.

    giu_xem=True: dừng GHI nhưng camera vẫn mở, hình xem trước vẫn chạy — quay
    xong một lượt (hoặc huỷ) thì admin quay lại được ngay trong cùng hộp thoại.
    Đóng hộp thoại thì gọi với giu_xem=False để trả camera về luồng giám sát.
    """
    with _session_lock:
        _dong_writer()
        path = _session["path"]
        person_id = person_id or _session["person_id"]
        frames = _session["frames"]
        da_quay = _session["recording"]
        _session.update({"recording": False, "path": None, "opened_at": time.time()})
        if not (giu_xem and _session["active"]):
            _ngat_phien()

    if not path or not os.path.exists(path):
        if not save or not da_quay:
            return {"status": "discarded" if da_quay else "closed", "frames": frames}
        return {"status": "error", "detail": "Không có đoạn quay nào."}

    giu_file = False
    try:
        if not save:
            return {"status": "discarded", "frames": frames}
        if not frames:
            return {"status": "error", "detail": "Không đọc được khung hình nào từ camera."}

        if defer:
            token = uuid.uuid4().hex
            with _cho_xu_ly_lock:
                _cho_xu_ly[token] = {"path": path, "frames": frames, "luc": time.time()}
            giu_file = True
            return {"status": "ok", "token": token, "frames": frames}

        return _chot_doan_quay(path, person_id, frames, max_faces)
    finally:
        if not giu_file and os.path.exists(path):
            os.unlink(path)


def capture_from_camera(person_id, connection_string, seconds=8, max_faces=MAX_FACES):
    """Quay trực tiếp từ một camera của hệ thống rồi tách khuôn mặt.

    Dùng cho camera RTSP/IP mà trình duyệt không mở được. Camera đang phát trực
    tiếp thì từ chối: thiết bị đang bị chiếm, mở lần hai luôn thất bại.
    """
    from .main import is_streaming, normalize_source, capture_backend

    if is_streaming(connection_string=connection_string):
        return {
            "status": "busy",
            "detail": "Camera này đang phát trực tiếp. Hãy bấm Stop ở trang Watch Stream rồi chụp lại.",
        }

    source = normalize_source(connection_string)
    cap = cv2.VideoCapture(source, capture_backend(source))
    if not cap.isOpened():
        cap.release()
        return {"status": "error", "detail": f"Không mở được camera: {connection_string}"}

    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    path = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False).name
    writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"mp4v"), min(fps, 25), (width, height))

    started = time.time()
    frames = 0
    while time.time() - started < seconds:
        ok, frame = cap.read()
        if not ok:
            break
        writer.write(frame)
        frames += 1
    writer.release()
    cap.release()

    if not frames:
        os.unlink(path)
        return {"status": "error", "detail": "Mở được camera nhưng không đọc được khung hình nào."}

    try:
        try:
            with _xu_ly_lock:
                faces = extract_faces(path, max_faces, person_id=person_id)
        except VideoBiTuChoi as e:
            return {"status": "error", "detail": str(e)}
        if not faces:
            return {"status": "error", "detail": "Không tìm thấy khuôn mặt nào trong đoạn vừa quay."}

        # Giữ lại đoạn video để người duyệt xem được thứ mình đang duyệt.
        import cloudinary.uploader
        uploaded = cloudinary.uploader.upload(
            path, resource_type="video", folder="face_enrollment",
            # Chuyển sẵn sang H.264 — xem ghi chú cùng chỗ trong main.py (upload_video).
            eager=[{"video_codec": "h264", "format": "mp4"}], eager_async=True,
        )
        video_url = ((uploaded.get("eager") or [{}])[0].get("secure_url")
                     or uploaded["secure_url"].replace("/upload/", "/upload/vc_h264/"))

        result = upload_faces(person_id, faces)
        result.update({"status": "ok", "faces": len(faces), "video_url": video_url, "frames": frames})
        return result
    finally:
        if os.path.exists(path):
            os.unlink(path)
