from datetime import datetime, timezone
import os
import pickle
import sys

from ultralytics import YOLO
# Suppress TensorFlow and oneDNN logs
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3'
os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'

import cv2
from modules.multi_task import face_people_detect
# KHÔNG import face_recognition (FaceNet) nữa: chỉ nạp module đó thôi đã dựng một
# phiên TensorFlow và đọc đồ thị 95 MB vào bộ nhớ. Nhận diện khuôn mặt giờ chạy
# bằng ArcFace/ONNX. File cũ vẫn còn để đối chiếu khi cần.
import torch
import torch.nn.functional as F
import mediapipe as mp

# Biến môi trường OMP_NUM_THREADS (đặt trong modules/__init__.py) không chặn được
# hết — mỗi thư viện còn giữ bộ đếm luồng riêng.
from modules import AI_NUM_THREADS, resolve_torch_device

if AI_NUM_THREADS:
    torch.set_num_threads(AI_NUM_THREADS)
    cv2.setNumThreads(AI_NUM_THREADS)

    # Bể luồng inter-op của torch không nghe theo set_num_threads và mặc định lấy
    # đúng bằng số nhân máy. Chỉ đặt được TRƯỚC khi có việc song song đầu tiên,
    # gọi muộn là ném RuntimeError — nên đặt ngay lúc nạp module.
    try:
        torch.set_num_interop_threads(AI_NUM_THREADS)
    except RuntimeError:
        pass

    # Ultralytics tự tính NUM_THREADS = min(8, số nhân - 1) rồi gọi
    # torch.set_num_threads(NUM_THREADS) bên trong select_device() mỗi lần chạy
    # predict, ghi đè luôn giới hạn đặt ở trên. Phải sửa cả hằng số của nó.
    # (ultralytics/utils/torch_utils.py — "reset OMP_NUM_THREADS for cpu training")
    try:
        import ultralytics.utils as _ul_utils
        import ultralytics.utils.torch_utils as _ul_torch_utils

        _ul_utils.NUM_THREADS = AI_NUM_THREADS
        _ul_torch_utils.NUM_THREADS = AI_NUM_THREADS
    except Exception as _e:
        print(f"⚠️ Không giới hạn được số luồng của Ultralytics: {_e}")
from modules.multi_task.HumanActionRecognition.src.lstm import ActionClassificationLSTM, WINDOW_SIZE
from modules.multi_task.HumanActionRecognition.src.utils import draw_keypoints
from modules.multi_task import config
from modules.multi_task import face_engine, face_identity, face_quality, face_tracker, stranger_registry

# Một bộ bám theo duy nhất cho luồng camera. Danh tính thuộc về mã bám theo chứ
# không thuộc về từng khung hình — xem face_tracker.py để biết vì sao.
_tracker = face_tracker.FaceTracker()


def reset_tracker():
    """Gọi khi đổi camera hoặc dừng quay: mã bám theo của cảnh cũ không còn nghĩa."""
    _tracker.reset()

# Vẽ bounding box và nhãn
def draw_box_with_label(img, x1, y1, x2, y2, label, color=(0, 255, 0), y_offset=15):
    cv2.rectangle(img, (x1, y1), (x2, y2), color, 2)
    text_pos = (x1, y1 - y_offset)
    cv2.putText(img, label, text_pos, cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)

# Trích xuất keypoints Pose từ Mediapipe
def extract_pose_keypoints(frame, pose_detector, mp_to_coco_map):
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    results = pose_detector.process(rgb)
    if not results.pose_landmarks:
        return None
    h, w = frame.shape[:2]
    keypoints = []
    for idx in mp_to_coco_map:
        kp = results.pose_landmarks.landmark[idx]
        x = min(int(kp.x * w), w - 1)
        y = min(int(kp.y * h), h - 1)
        keypoints.append([x, y, kp.z])
    return torch.tensor(keypoints, dtype=torch.float32)

# Predict action từ LSTM
def predict_action(lstm, buffer_window, features, device, LABELS):
    if len(buffer_window) < WINDOW_SIZE:
        buffer_window.append(features)
        return None
    arr = torch.tensor(buffer_window, dtype=torch.float32).unsqueeze(0).to(device)
    with torch.no_grad():
        logits = lstm(arr)
        probs = F.softmax(logits, dim=1)
        idx = probs.argmax(dim=1).item()
    buffer_window.pop(0)
    buffer_window.append(features)
    return LABELS.get(idx, 'NoAction')

# Hàm đa nhiệm: phát hiện, nhận diện và ghi nhãn

def multy_task_model(img, model_face_person, model_face_id, class_face_id,
                     pose_detector, lstm_classifier, LABELS, mp_to_coco_map, buffer_window,
                     device,
                     run_faceid_emotionid=True, run_action=True, run_person=True,
                     tracker=None, observe_enroll=True, so_tay_vung_tinh=None):
    """Các cờ run_* bật/tắt từng phần để giảm thời gian xử lý mỗi khung hình.

    Hai bộ phát hiện tách hẳn nhau, nên tắt cái nào là tiết kiệm trọn cái đó:

        run_faceid_emotionid  ->  SCRFD (~11 ms) + ArcFace (~5 ms mỗi khuôn mặt,
                                  và chỉ tính khi mã bám theo cần, không phải
                                  mỗi khung hình)
        run_person / run_action -> YOLO (~13 ms trên MPS)
        run_action            ->  thêm MediaPipe Pose + LSTM cho TỪNG người,
                                  đây là phần đắt nhất

    Trả về thêm `announcements` so với trước: danh sách người vừa được chốt danh
    tính ở khung hình này, dùng cho phần chào bằng giọng nói.
    """
    annotations = []  # list of tuples (x1,y1,x2,y2,label,color)

    # 1. Phát hiện người bằng YOLO — CHỈ khi thật sự cần.
    #
    # Trước đây YOLO luôn chạy vì nó lo cả mặt lẫn người. Giờ khuôn mặt do SCRFD
    # đảm nhiệm (kèm 5 điểm mốc để căn chỉnh, thứ YOLO không có), nên ở cấu hình
    # mặc định — chỉ bật nhận diện khuôn mặt — YOLO không còn việc gì và được bỏ
    # hẳn: tiết kiệm trọn 13,4 ms mỗi khung hình.
    person_boxes = []
    if run_person or run_action:
        detections = face_people_detect.predict_face_people(model_face_person, img, config.IOU_FACE_PERSON)
        for det in detections:
            for box in det.boxes:
                if det.names[int(box.cls[0])] != 'person':
                    continue
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                person_boxes.append((x1, y1, x2, y2))

    # 2. Khuôn mặt: phát hiện -> bám theo -> bỏ phiếu danh tính
    #
    # Đặc trưng KHÔNG được tính lại mỗi khung hình. Mã bám theo nào chưa chốt thì
    # tính hai khung một lần; chốt rồi thì 40 khung mới kiểm lại. Người đứng nói
    # chuyện hai phút trước camera chỉ tốn vài lần tính thay vì hơn nghìn lần.
    face_boxes, name_f_e_list, score_f_list = [], [], []
    # Điểm tin cậy CỦA BỘ DÒ và 5 điểm mốc, đi kèm để phần lưu lịch sử lọc được
    # ảnh rác. `score_f_list` là điểm NHẬN DIỆN (giống ai trong kho) — với người
    # lạ nó gần 0, nên không dùng để trả lời "đây có phải khuôn mặt không".
    det_score_list, kps_list = [], []
    tracks = []
    announcements = []

    if run_faceid_emotionid:
        engine = face_engine.get_engine()
        store = face_identity.get_store()

        detections = engine.detect(img)

        # Bỏ những chỗ CỐ ĐỊNH — mặt in trên tranh tường, mặt trên màn hình treo.
        #
        # Phải bỏ NGAY ĐÂY, trước bộ bám vết. Lọc muộn hơn thì mảng tranh vẫn kịp
        # chiếm một nhãn "Người lạ N", kích hoạt lời chào, và bật máy quay — đúng
        # ba thứ cần chặn. Xem modules/multi_task/static_regions.py để biết số đo
        # đã dùng để chọn ngưỡng.
        if so_tay_vung_tinh is not None:
            detections = so_tay_vung_tinh.loc(
                detections, (img.shape[1], img.shape[0]))

        # Mặt quá nhỏ hoặc quá mờ thì không nhận diện nổi; giữ khung để vẽ nhưng
        # không đem đi đoán, vì đoán bừa chính là nguồn gốc của tên nhấp nháy.
        usable, chat_luong = [], []
        for det in detections:
            ok, _sharp = face_tracker.face_quality(img, det[0])
            usable.append(ok)
            # Chấm kỹ hơn (nét trên đúng vùng mặt, hướng nhoè, độ nghiêng) — chỉ
            # khung TỐT mới được bỏ phiếu "không quen" (face_quality.py).
            try:
                chat_luong.append(face_quality.cham(img, det[0], det[1], det[2]))
            except Exception:
                chat_luong.append(None)

        # Mỗi camera đưa vào bộ bám vết CỦA RIÊNG NÓ. Dùng chung một bộ cho nhiều
        # camera thì hai người ở hai phòng rơi vào cùng không gian mã, và tên đã
        # chốt ở camera này bị đắp sang người ở camera kia.
        tracks = (tracker or _tracker).update(detections)

        # Phiên ghi danh không chạm quan sát ké ở đây.
        #
        # Nó cần đúng hai thứ mà chỗ này vừa tính xong: `detections` (kèm 5 điểm
        # mốc để đo hướng mặt) và `tracks` (để biết quản trị viên có trong khung
        # hình không). Tính lại ở nơi khác là chạy SCRFD lần thứ hai trên cùng một
        # khung hình.
        #
        # Không có phiên nào đang chạy thì hàm này thoát ngay ở dòng đầu, nên chế
        # độ giám sát bình thường không gánh thêm gì.
        # Chỉ camera chính đưa hình vào phiên ghi danh. Phiên được mở cho ĐÚNG MỘT
        # camera; nếu mọi camera cùng đổ khung hình vào thì người đứng trước camera
        # khác cũng bị tính vào phiên đang mở. Khi camera IP có loa và micro thì
        # chỗ này chuyển sang lọc theo mã camera của phiên.
        if observe_enroll:
            try:
                from modules.enroll import session as _enroll_session
                _enroll_session.observe(img, detections, tracks)
            except Exception:
                pass

        need = [i for i, t in enumerate(tracks) if usable[i] and t.needs_embedding()]
        if need:
            kept, embeddings = engine.embed_boxes(img, [detections[i] for i in need])
            for slot, emb in zip(kept, embeddings):
                track = tracks[need[slot]]
                cl = chat_luong[need[slot]]
                name, score, _gap = store.match(emb)
                was_settled = track.settled
                track.vote(name, score, quality=cl, emb=emb, store=store)

                # Người lạ: xin sổ tay một nhãn ổn định ("Người lạ 1", "Người lạ 2").
                #
                # Không có bước này thì MỌI người không nhận ra đều chung tên
                # "Unknown", nên một người đi qua rồi quay lại sau vài giây bị ghi
                # thành hai lượt rời rạc, và hai người lạ đứng cạnh nhau không phân
                # biệt được. Chỉ xin khi ĐÃ CHỐT là người lạ — xin lúc còn đang
                # đoán thì nhãn nhảy loạn theo từng khung hình.
                if track.settled and track.state == face_tracker.STRANGER and not track.stranger_label:
                    try:
                        # Vector ĐẠI DIỆN của cả vết (các khung rõ nhất), không
                        # phải một khung lẻ — khung lúc chốt thường xa/nghiêng.
                        mau = track.template()
                        track.stranger_label = stranger_registry.nhan_dien(emb if mau is None else mau)
                    except Exception as e:
                        print(f"⚠️ Sổ tay người lạ lỗi: {e}")
                elif (was_settled and track.state == face_tracker.STRANGER and track.stranger_label
                      and (cl is None or cl.get("tot"))):
                    # Lần tính lại định kỳ của người lạ đã có nhãn: bồi thêm mẫu để
                    # tâm của họ vững dần, lần sau quay lại dễ nhận lại đúng nhãn.
                    try:
                        stranger_registry.bo_sung(track.stranger_label, emb)
                    except Exception as e:
                        print(f"⚠️ Sổ tay người lạ lỗi: {e}")
                # Chốt xong lần đầu -> báo cho phần chào hỏi đúng MỘT lần.
                if track.settled and not was_settled and not track.announced:
                    track.announced = True
                    announcements.append({
                        "track_id": track.id,
                        "name": track.name,
                        "score": track.best_score,
                        "known": track.state == face_tracker.KNOWN,
                    })

        for track in tracks:
            face_boxes.append(track.box)
            name_f_e_list.append(track.label)
            score_f_list.append(track.best_score)
            det_score_list.append(track.score)
            kps_list.append(track.kps)

    # 3. Action recognition
    name_action_list = []
    if run_action and person_boxes:
        for (x1, y1, x2, y2) in person_boxes:
            crop = img[y1:y2, x1:x2]
            kpts = extract_pose_keypoints(crop, pose_detector, mp_to_coco_map)
            action = 'NoAction'
            if kpts is not None:
                draw_keypoints(kpts.cpu().numpy(), crop)
                feats = kpts[:, :2].flatten().tolist()
                action = predict_action(lstm_classifier, buffer_window, feats, device, LABELS) or 'NoAction'
            name_action_list.append(action)
    
    # 3.5. Map face -> person theo IOU
    def compute_iou(boxA, boxB):
        # boxA, boxB = (x1, y1, x2, y2)
        xA = max(boxA[0], boxB[0])
        yA = max(boxA[1], boxB[1])
        xB = min(boxA[2], boxB[2])
        yB = min(boxA[3], boxB[3])

        interWidth = max(0, xB - xA)
        interHeight = max(0, yB - yA)
        interArea = interWidth * interHeight

        boxAArea = (boxA[2] - boxA[0]) * (boxA[3] - boxA[1])
        boxBArea = (boxB[2] - boxB[0]) * (boxB[3] - boxB[1])

        unionArea = boxAArea + boxBArea - interArea

        if unionArea == 0:
            return 0.0

        iou = interArea / unionArea
        return iou

    face_to_person_idx = []
    for face_box in face_boxes:
        best_iou = 0
        matched_idx = -1
        for idx, person_box in enumerate(person_boxes):
            iou = compute_iou(face_box, person_box)
            if iou > best_iou:
                best_iou = iou
                matched_idx = idx
        face_to_person_idx.append(matched_idx)

    # 3.6. Gộp thông tin người: face, action, person
    #
    # QUAN TRỌNG: trước đây dòng này là zip(person_boxes, name_action_list).
    # Khi tắt nhận diện hành động thì name_action_list rỗng, zip() không sinh
    # phần tử nào, nên person_infos rỗng và KHÔNG lưu được gì — kể cả khuôn mặt
    # đã nhận ra. Giờ duyệt theo person_boxes và lấy hành động nếu có.
    person_infos = []
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    for i, person_box in enumerate(person_boxes):
        matched_faces = [f_idx for f_idx, p_idx in enumerate(face_to_person_idx) if p_idx == i]

        if matched_faces:
            face_idx = matched_faces[0]
            name = name_f_e_list[face_idx] if face_idx < len(name_f_e_list) else 'Unknown'
            score = score_f_list[face_idx] if face_idx < len(score_f_list) else 0.0
            face_box = face_boxes[face_idx]
            track_id = tracks[face_idx].id if face_idx < len(tracks) else None
            # Đã CHỐT danh tính hay còn đang thu thập phiếu.
            #
            # Cần cờ này vì `name` lúc chưa chốt là "..." (chính là chữ "Face..."
            # hiện trên màn hình), mà hàm tra người trong CSDL lại lùi mọi tên lạ
            # về bản ghi giữ chỗ "Unknown". Hệ quả: khuôn mặt còn đang đoán dở vẫn
            # được lưu vào lịch sử, đội lốt người lạ. Có cờ này mới lọc ra được.
            settled = tracks[face_idx].settled if face_idx < len(tracks) else False
            det_score = det_score_list[face_idx] if face_idx < len(det_score_list) else 0.0
            kps = kps_list[face_idx] if face_idx < len(kps_list) else None
        else:
            name = 'Unknown'
            score = 0.0
            face_box = None
            track_id = None
            settled = False
            det_score = 0.0
            kps = None

        person_infos.append({
            "person_box": person_box,
            "name": name,
            "score": score,
            "face_box": face_box,
            "det_score": det_score,
            "kps": kps,
            "track_id": track_id,
            "settled": settled,
            "action": name_action_list[i] if i < len(name_action_list) else 'NoAction',
            "timestamp": now_iso
        })

    # Khuôn mặt không gắn được vào khung người nào (thường gặp khi tắt phần
    # người) vẫn phải được ghi lại, nếu không bật mỗi nhận diện khuôn mặt sẽ
    # không lưu được dữ liệu nào.
    matched_face_idxs = {f_idx for f_idx, p_idx in enumerate(face_to_person_idx) if p_idx != -1 and p_idx < len(person_boxes)}
    for f_idx, face_box in enumerate(face_boxes):
        if f_idx in matched_face_idxs:
            continue
        person_infos.append({
            "person_box": face_box,  # không có khung người thì dùng khung mặt
            "name": name_f_e_list[f_idx] if f_idx < len(name_f_e_list) else 'Unknown',
            "score": score_f_list[f_idx] if f_idx < len(score_f_list) else 0.0,
            "face_box": face_box,
            "det_score": det_score_list[f_idx] if f_idx < len(det_score_list) else 0.0,
            "kps": kps_list[f_idx] if f_idx < len(kps_list) else None,
            "track_id": tracks[f_idx].id if f_idx < len(tracks) else None,
            "settled": tracks[f_idx].settled if f_idx < len(tracks) else False,
            "action": 'NoAction',
            "timestamp": now_iso
        })

    # 4. Tạo annotations
    
    # # Face boxes + names
    # for (box, name) in zip(face_boxes, name_f_e_list):
    #     x1, y1, x2, y2 = box
    #     annotations.append((x1, y1, x2, y2, f'Face: {name}', (0, 255, 0)))
    # # Person boxes + actions
    # for (box, action) in zip(person_boxes, name_action_list):
    #     x1, y1, x2, y2 = box
    #     annotations.append((x1, y1, x2, y2, f'Action: {action}', (255, 0, 0)))

    annotations = []
    for info in person_infos:
        # Khi chỉ bật khuôn mặt, person_box chính là face_box — vẽ cả hai sẽ ra
        # hai khung chồng khít lên nhau với hai nhãn khác nhau.
        same_box = info["face_box"] is not None and tuple(info["person_box"]) == tuple(info["face_box"])

        if not same_box:
            x1, y1, x2, y2 = info["person_box"]
            label = info["name"] if not run_action else f"{info['name']} - {info['action']}"
            annotations.append((x1, y1, x2, y2, label, (255, 0, 0)))

        if info["face_box"]:
            fx1, fy1, fx2, fy2 = info["face_box"]
            face_label = f"Face: {info['name']}"
            if same_box and run_action and info["action"] != 'NoAction':
                face_label = f"{face_label} - {info['action']}"
            annotations.append((fx1, fy1, fx2, fy2, face_label, (0, 255, 0)))

    # 5. Vẽ tất cả annotations lên một BẢN SAO, tránh trồng nhãn
    #
    # PHẢI vẽ lên bản sao, không vẽ đè lên khung hình gốc của người gọi.
    # Trước đây vẽ thẳng vào `img`, mà `img` chính là khung hình mà phần lưu lịch
    # sử dùng để CẮT KHUÔN MẶT — nên mỗi ảnh mặt cắt ra đều dính nguyên khung màu
    # vẽ quanh mặt và dòng chữ tên đè lên. Bản sao giữ khung gốc sạch cho việc cắt,
    # còn bản đã vẽ vẫn trả về như cũ cho luồng hình trực tiếp.
    img_ve = img.copy()
    for (x1, y1, x2, y2, lbl, col) in annotations:
        # Người đã chốt tên vẽ khung xanh lá, đang nhận diện vẽ khung vàng —
        # nhìn màn hình là biết ngay hệ thống đang chắc hay đang phân vân.
        if lbl.endswith('...'):
            col = (0, 200, 255)
        draw_box_with_label(img_ve, x1, y1, x2, y2, lbl, col)

    # `announcements` là các mã bám theo VỪA chốt danh tính ở khung hình này —
    # đúng bằng số câu chào cần phát. Phần chào hỏi không phải tự suy ra từ chuỗi
    # tên rời rạc nữa.
    return img_ve, name_f_e_list, face_boxes, name_action_list, person_boxes, person_infos, announcements

# Hàm load models
def load_models():
    # Trước đây chỉ hỏi torch.cuda.is_available(): máy Mac không có CUDA nên rơi
    # thẳng xuống CPU, bỏ phí hoàn toàn GPU của chip M-series. Đo thực tế trên
    # iMac M3: YOLO 50,1 ms trên CPU so với 13,4 ms trên MPS, và kết quả phát hiện
    # giống hệt nhau (lệch độ tin cậy 0,00000, lệch toạ độ 0,000 px).
    device_str = resolve_torch_device()
    if device_str.startswith('cuda'):
        print("✅ Dùng GPU NVIDIA (CUDA).")
    elif device_str == 'mps':
        print("✅ Dùng GPU Apple (MPS).")
    else:
        print("⚠️ Không có GPU dùng được. Chạy trên CPU.")

    model_face_person = YOLO(config.YOLO_FACE_PERSON_MODEL).to(device_str)

    # Dựng sẵn bộ nhận diện khuôn mặt và kho đặc trưng ngay lúc khởi động, để lỗi
    # thiếu model hay hỏng kho lộ ra ở đây chứ không phải ở khung hình đầu tiên
    # khi có người bước vào. `model_face_id`/`class_face_id` giữ lại đúng vị trí
    # trong bộ giá trị trả về để chỗ gọi không phải sửa; giờ chúng chứa bộ máy
    # ArcFace và danh sách người trong kho.
    model_face_id = face_engine.get_engine()
    class_face_id = face_identity.get_store().names
    if not class_face_id:
        print("⚠️ Kho khuôn mặt rỗng — sẽ chỉ báo 'Unknown'. "
              "Chạy lại phần ghi danh (nút Train lại) để dựng kho.")

    device = torch.device(device_str)

    # Phân tích hành vi đã dừng (config.PHAN_TICH_HANH_VI_DA_DUNG): không nạp mô hình
    # thì cũng không có cách nào chạy nó, kể cả khi công tắc bị đặt sai.
    lstm_classifier = None
    if not config.PHAN_TICH_HANH_VI_DA_DUNG:
        lstm_classifier = ActionClassificationLSTM.load_from_checkpoint(
            config.MODEL_ACTION, map_location=device)
        lstm_classifier.to(device).eval()

    return model_face_person, model_face_id, class_face_id, lstm_classifier, device




# Hàm main để test toàn bộ pipeline
def main():
    model_face_person, model_face_id, class_face_id, lstm_classifier, device = load_models()
    LABELS = config.LABELS_ACTION

    pose_detector = mp.solutions.pose.Pose(min_detection_confidence=0.5, min_tracking_confidence=0.5)
    mp_to_coco_map = config.MP_TO_COCO_MAP
    buffer_window = []

    cap = cv2.VideoCapture(config.URL_CAM)
    if not cap.isOpened():
        cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open video source: {config.URL_CAM}")

    while True:
        ret, frame = cap.read()
        if not ret:
            break
        out = multy_task_model(frame, model_face_person, model_face_id, class_face_id,
                               pose_detector, lstm_classifier, LABELS, mp_to_coco_map, buffer_window,
                               device)[0]
        
        # Đầu ra multy_task_model có dạng (tên người và tên hành vi): out, name_list, face_boxes, action_list, person_boxes
        cv2.imshow('MultiTask Test', out)
        if cv2.waitKey(1) & 0xFF == ord('q'):
            break

    cap.release()
    cv2.destroyAllWindows()

if __name__ == '__main__':
    main()