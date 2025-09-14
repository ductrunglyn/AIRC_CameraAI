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
from modules.multi_task import face_recognition
import torch
import torch.nn.functional as F
import mediapipe as mp
import tensorflow as tf
# Disable eager execution for compatibility
tf.compat.v1.disable_eager_execution()

from modules.multi_task.HumanActionRecognition.src.lstm import ActionClassificationLSTM, WINDOW_SIZE
from modules.multi_task.HumanActionRecognition.src.utils import draw_keypoints
from modules.multi_task import config

# Vẽ bounding box và nhãn
def draw_box_with_label(img, x1, y1, x2, y2, label,
                        box_color=(0,255,0),    # viền bbox
                        text_color=(0,255,255),   # màu chữ
                        bg_color=(0,0,0),       # nền đen
                        alpha=0.5,              # độ mờ nền
                        font_scale=0.5,         # nhỏ hơn 0.6
                        thickness=1):           # nét mảnh hơn 2
    # Vẽ bbox
    cv2.rectangle(img, (x1, y1), (x2, y2), box_color, 2)

    # Tính kích thước text
    font = cv2.FONT_HERSHEY_SIMPLEX
    (text_w, text_h), baseline = cv2.getTextSize(label, font, font_scale, thickness)

    # Toạ độ khung text (nằm ngay trên bbox)
    text_x = x1
    text_y = max(y1 - 5, text_h + 5)
    box_coords = ((text_x, text_y - text_h - baseline),
                  (text_x + text_w, text_y + baseline))

    # Vẽ nền đen mờ bằng overlay
    overlay = img.copy()
    cv2.rectangle(overlay, box_coords[0], box_coords[1], bg_color, -1)
    cv2.addWeighted(overlay, alpha, img, 1 - alpha, 0, img)

    # Vẽ chữ
    cv2.putText(img, label, (text_x, text_y),
                font, font_scale, text_color, thickness, cv2.LINE_AA)

    return img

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

# Nhận diện khuôn mặt
def process_faces(face_imgs, model_face_id, class_face_id):
    results = []
    for img in face_imgs:
        try:
            res_list = face_recognition.compare_faces(img, model_face_id, class_face_id)
            results.append(res_list)
        except Exception:
            results.append([])
    return results

# Hàm đa nhiệm: phát hiện, nhận diện và ghi nhãn

def multy_task_model(img, model_face_person, model_face_id, class_face_id,
                     pose_detector, lstm_classifier, LABELS, mp_to_coco_map, buffer_window,
                     device,
                     run_faceid_emotionid=True, run_action=True,):
    annotations = []  # list of tuples (x1,y1,x2,y2,label,color)

    # 1. Face & Person detection
    detections = face_people_detect.predict_face_people(model_face_person, img, config.IOU_FACE_PERSON)
    face_boxes, person_boxes = [], []
    for det in detections:
        for box in det.boxes:
            cls = int(box.cls[0]); label = det.names[cls]
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            if label == 'face':
                face_boxes.append((x1, y1, x2, y2))
            elif label == 'person':
                person_boxes.append((x1, y1, x2, y2))
    
    # 1.5 Map face to person box
    def box_center(box):
        x1, y1, x2, y2 = box
        return (x1 + x2) // 2, (y1 + y2) // 2

    face_to_person_idx = [-1] * len(face_boxes)
    person_centers = [box_center(box) for box in person_boxes]

    for i, face_box in enumerate(face_boxes):
        f_cx, f_cy = box_center(face_box)
        min_dist = float('inf')
        matched_idx = -1
        for j, p_center in enumerate(person_centers):
            dist = ((f_cx - p_center[0])**2 + (f_cy - p_center[1])**2) ** 0.5
            if dist < min_dist:
                min_dist = dist
                matched_idx = j
        face_to_person_idx[i] = matched_idx

    # 2. Face recognition
    name_f_e_list = []
    if run_faceid_emotionid and face_boxes:
        crops = [img[y1:y2, x1:x2] for (x1, y1, x2, y2) in face_boxes]
        face_results = process_faces(crops, model_face_id, class_face_id)
        for (box, res) in zip(face_boxes, face_results):
            x1, y1, x2, y2 = box
            name = 'Guest'
            if res and res[0][1] > config.IOU_FACE_ID:
                name = res[0][0]
            name_f_e_list.append(name)

    # 3. Action recognition
    name_action_list = []
    if run_action and person_boxes:
        for (x1, y1, x2, y2) in person_boxes:
            crop = img[y1:y2, x1:x2]
            kpts = extract_pose_keypoints(crop, pose_detector, mp_to_coco_map)
            action = 'NoAction'
            if kpts is not None:
                # draw_keypoints(kpts.cpu().numpy(), crop)
                feats = kpts[:, :2].flatten().tolist()
                action = predict_action(lstm_classifier, buffer_window, feats, device, LABELS) or 'No Action'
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
    person_infos = []

    for i, (person_box, action) in enumerate(zip(person_boxes, name_action_list)):
        matched_faces = [f_idx for f_idx, p_idx in enumerate(face_to_person_idx) if p_idx == i]

        if matched_faces:
            face_idx = matched_faces[0]
            name = name_f_e_list[face_idx]
            face_box = face_boxes[face_idx]
        else:
            name = 'Guest'
            face_box = None

        person_infos.append({
            "person_box": person_box,
            "name": name,
            "face_box": face_box,
            "action": action,
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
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
        x1, y1, x2, y2 = info["person_box"]
        label = f"{info['name']} - {info['action']}"
        annotations.append((x1, y1, x2, y2, label, (255, 50, 0)))

        # if info["face_box"]:
        #     fx1, fy1, fx2, fy2 = info["face_box"]
        #     annotations.append((fx1, fy1, fx2, fy2, f"Face: {info['name']}", (0, 165, 255)))

    # 5. Vẽ tất cả annotations cùng lúc, tránh trồng nhãn
    for (x1, y1, x2, y2, lbl, col) in annotations:
        draw_box_with_label(img, x1, y1, x2, y2, lbl, col)

    return img, name_f_e_list, face_boxes, name_action_list, person_boxes, person_infos

# Hàm load models
def load_models():
    if torch.cuda.is_available():
        device_str = 'cuda:0'
        print("✅ CUDA available. Using GPU.")
    else:
        device_str = 'cpu'
        print("⚠️ CUDA not available. Using CPU.")

    model_face_person = YOLO(config.YOLO_FACE_PERSON_MODEL).to(device_str)

    with open(config.FACEID_AIRC_MODEL, 'rb') as file:
        model_face_id, class_face_id = pickle.load(file)

    device = torch.device(device_str)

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
        out, name_f_e_list, face_boxes, name_action_list, person_boxes = multy_task_model(frame, model_face_person, model_face_id, class_face_id,
                                           pose_detector, lstm_classifier, LABELS, mp_to_coco_map, buffer_window,
                                           device)
        
        # Đầu ra multy_task_model có dạng (tên người và tên hành vi): out, name_list, face_boxes, action_list, person_boxes
        cv2.imshow('MultiTask Test', out)
        if cv2.waitKey(1) & 0xFF == ord('q'):
            break

    cap.release()
    cv2.destroyAllWindows()

if __name__ == '__main__':
    main()