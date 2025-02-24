import cv2
import config
import face_people_detect
import face_recognition
import hand_detect
import emotion_recognition
import torch
import torch.nn.functional as F
import math
import numpy as np
from HumanActionRecognition.src.lstm import WINDOW_SIZE
from HumanActionRecognition.src.utils import draw_keypoints

# Vẽ khung và nhãn với chỉ số khuôn mặt hoặc người
def draw_box_with_label(img, x1, y1, x2, y2, label=None, color=(0, 255, 0)):
    """Vẽ khung và nhãn trên ảnh."""
    cv2.rectangle(img, (x1, y1), (x2, y2), color, 1)
    if label is not None:
        cv2.putText(img, label, (x1, y2 + 40), cv2.FONT_HERSHEY_COMPLEX_SMALL, 1, color, 1)

# Trích xuất keypoints pose từ Mediapipe
def extract_pose_keypoints(frame, pose_detector, mp_to_coco_map):
    """Trích xuất pose keypoints từ Mediapipe."""
    image_rows, image_cols, _ = frame.shape
    pose_outputs = pose_detector.process(frame)
    if not pose_outputs.pose_landmarks:
        return None

    landmarks = pose_outputs.pose_landmarks.landmark
    coco_keypoints = [
        [
            min(math.floor(kp.x * image_cols), image_cols - 1),
            min(math.floor(kp.y * image_rows), image_rows - 1),
            kp.z
        ] for mp_index in mp_to_coco_map.keys() for kp in [landmarks[mp_index]]
    ]
    return torch.tensor(coco_keypoints, dtype=torch.float32)

# Dự đoán hành động từ LSTM
def predict_action(LABELS, lstm_classifier, buffer_window, features, device):
    """Dự đoán hành động từ LSTM."""
    if len(buffer_window) < WINDOW_SIZE:
        buffer_window.append(features)
        return None

    # model_input = torch.unsqueeze(torch.tensor(buffer_window, dtype=torch.float32), dim=0).to(device)
    # y_pred = lstm_classifier(model_input)
    # prob = F.softmax(y_pred, dim=1)
    # pred_index = prob.argmax(dim=1).item()

    model_input = torch.Tensor(np.array(buffer_window, dtype=np.float32)).to(device)
    model_input = torch.unsqueeze(model_input, dim=0)
    y_pred = lstm_classifier(model_input)
    prob = F.softmax(y_pred, dim=1)
    pred_index = prob.data.max(dim=1)[1]
    
    buffer_window.pop(0)
    buffer_window.append(features)

    return LABELS[pred_index]

# Xử lý nhận diện khuôn mặt và cảm xúc
def process_faces(face_imgs, model_face_id, class_face_id, model_emotion, run_faceid_emotionid=True):
    """Nhận diện khuôn mặt và cảm xúc."""
    results_face_recognition = []
    emotion_labels = []

    if run_faceid_emotionid:
        for face_img in face_imgs:
            try:
                result = face_recognition.compare_faces(face_img, model_face_id, class_face_id)
                results_face_recognition.append(result)
            except Exception as e:
                print(f"Lỗi nhận diện khuôn mặt: {e}")
                results_face_recognition.append(None)

            try:
                emotion_label = emotion_recognition.run_emotion(face_img, config.LABELS_EMOTION, model_emotion)
                emotion_labels.append(emotion_label)
            except Exception as e:
                print(f"Lỗi nhận diện cảm xúc: {e}")
                emotion_labels.append("Unknown")

    return results_face_recognition, emotion_labels

def multy_task_model(img, model_emotion, model_face_person, model_face_id, class_face_id, hands,
                     keypoint_classifier, point_history, keypoint_classifier_labels, conf, 
                     pose_detector, lstm_classifier, LABELS, device, mp_to_coco_map, 
                     classes=[], buffer_window=None, run_faceid_emotionid=False, run_hands=False, run_action=True):
    """Mô hình đa nhiệm."""
    name_f_e_list = []
    name_action_list = []
    face_boxes = []  # Tọa độ khung của các khuôn mặt
    person_boxes = []  # Tọa độ khung của các người
    buffer_window = buffer_window if buffer_window else []

    # Phát hiện khuôn mặt và người
    try:
        results_detect_face_people = face_people_detect.predict_face_people(model_face_person, img, conf, classes)
    except Exception as e:
        print(f"Lỗi phát hiện khuôn mặt/người: {e}")
        return img, name_f_e_list, len(name_f_e_list), face_boxes, len(person_boxes), name_action_list, person_boxes

    # Phân loại đối tượng khuôn mặt và người
    for result in results_detect_face_people:
        for box in result.boxes:
            cls = int(box.cls[0])
            label = result.names[cls]
            x1, y1, x2, y2 = map(int, box.xyxy[0])

            if label == "face":
                face_boxes.append((x1, y1, x2, y2))
                name_f_e_list.append(None)  # Placeholder for face recognition result
                draw_box_with_label(img, x1, y1, x2, y2, label=f"Face {len(face_boxes)}", color=(0, 255, 0))
            elif label == "person":
                person_boxes.append((x1, y1, x2, y2))
                draw_box_with_label(img, x1, y1, x2, y2, label=f"Person {len(person_boxes)}", color=(0, 0, 255))

    # Xử lý khuôn mặt và cảm xúc
    if run_faceid_emotionid:
        results_face_recognition, emotion_labels = process_faces([img[y1:y2, x1:x2] for (x1, y1, x2, y2) in face_boxes],
                                                                model_face_id, class_face_id, model_emotion, run_faceid_emotionid)
        for idx, (x1, y1, x2, y2) in enumerate(face_boxes):
            if idx < len(results_face_recognition):
                # name_f_e = f"Face {idx + 1}: Doan Xem! - {emotion_labels[idx]}"
                name_f_e = f"Face {idx + 1}: Doan Xem!"
                if results_face_recognition[idx]:
                    name, prob = results_face_recognition[idx][0]
                    # Cập nhật tên và cảm xúc nếu có xác suất đủ cao
                    # name_f_e = f"Face {idx + 1}: {name} - {emotion_labels[idx]}" if prob > config.IOU_FACE_ID else name_f_e
                    name_f_e = f"Face {idx + 1}: {name}" if prob > config.IOU_FACE_ID else name_f_e

                name_f_e_list[idx] = name_f_e
                # draw_box_with_label(img, x1, y1, x2, y2, label=name_f_e, color=(0, 255, 0))

    # Xử lý hành vi tay
    if run_hands:
        try:
            use_brect = True
            img = hand_detect.hand_detection(img, hands, keypoint_classifier, point_history, keypoint_classifier_labels, use_brect)
        except Exception as e:
            print(f"Lỗi nhận diện hành vi tay: {e}")

    # Nhận diện hành động
    if run_action:
        for i, (x1, y1, x2, y2) in enumerate(person_boxes):
            cropped_img = img[y1:y2, x1:x2]
            person_keypoints = extract_pose_keypoints(cropped_img, pose_detector, mp_to_coco_map)
            if person_keypoints is not None:
                draw_keypoints(person_keypoints, img[y1:y2, x1:x2])
                features = person_keypoints[:, :2].flatten().tolist()
                action_label = predict_action(LABELS, lstm_classifier, buffer_window, features, device)
                print("----------->", action_label)
                name_action_list.append(f"Person {i + 1}: {action_label if action_label else 'NoAction'}")
            else:
                name_action_list.append(f"Person {i + 1}: NoAction")

    return img, name_f_e_list, face_boxes, name_action_list, person_boxes
