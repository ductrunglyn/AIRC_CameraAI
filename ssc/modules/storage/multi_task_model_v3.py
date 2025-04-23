import os
import pickle
import sys

from ultralytics import YOLO
# Suppress TensorFlow and oneDNN logs
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3'
os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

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

    # 2. Face recognition
    name_f_e_list = []
    if run_faceid_emotionid and face_boxes:
        crops = [img[y1:y2, x1:x2] for (x1, y1, x2, y2) in face_boxes]
        face_results = process_faces(crops, model_face_id, class_face_id)
        for (box, res) in zip(face_boxes, face_results):
            x1, y1, x2, y2 = box
            name = 'Unknown'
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
                draw_keypoints(kpts.cpu().numpy(), crop)
                feats = kpts[:, :2].flatten().tolist()
                action = predict_action(lstm_classifier, buffer_window, feats, device, LABELS) or 'NoAction'
            name_action_list.append(action)

    # 4. Tạo annotations
    # Face boxes + names
    for (box, name) in zip(face_boxes, name_f_e_list):
        x1, y1, x2, y2 = box
        annotations.append((x1, y1, x2, y2, f'Face: {name}', (0, 255, 0)))
    # Person boxes + actions
    for (box, action) in zip(person_boxes, name_action_list):
        x1, y1, x2, y2 = box
        annotations.append((x1, y1, x2, y2, f'Action: {action}', (255, 0, 0)))

    # 5. Vẽ tất cả annotations cùng lúc, tránh trồng nhãn
    for (x1, y1, x2, y2, lbl, col) in annotations:
        draw_box_with_label(img, x1, y1, x2, y2, lbl, col)

    return img, name_f_e_list, face_boxes, name_action_list, person_boxes

# Hàm load models
def load_models():
    model_face_person = YOLO(config.YOLO_FACE_PERSON_MODEL)
    model_face_person.model.to('cuda' if torch.cuda.is_available() else 'cpu')

    with open(config.FACEID_AIRC_MODEL, 'rb') as file:
        model_face_id, class_face_id = pickle.load(file)

    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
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
    print('-----------------------------')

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
        
        print("---> name", name_f_e_list)
        print("---> action", name_action_list)
        # Đầu ra multy_task_model có dạng (tên người và tên hành vi): out, name_list, face_boxes, action_list, person_boxes
        cv2.imshow('MultiTask Test', out)
        if cv2.waitKey(1) & 0xFF == ord('q'):
            break

    cap.release()
    cv2.destroyAllWindows()

if __name__ == '__main__':
    print('alo')
    main()