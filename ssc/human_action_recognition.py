import cv2
import torch
import torch.nn.functional as F
import numpy as np
import math
import mediapipe as mp
from HumanActionRecognition.src.lstm import ActionClassificationLSTM, WINDOW_SIZE
from HumanActionRecognition.src.utils import draw_keypoints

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
    return torch.tensor(coco_keypoints)

def predict_action(LABELS, lstm_classifier, buffer_window, features, device):
    """Dự đoán hành động từ LSTM."""
    if len(buffer_window) < WINDOW_SIZE:
        buffer_window.append(features)
        return None

    model_input = torch.Tensor(np.array(buffer_window, dtype=np.float32)).to(device)
    model_input = torch.unsqueeze(model_input, dim=0)
    y_pred = lstm_classifier(model_input)
    prob = F.softmax(y_pred, dim=1)
    pred_index = prob.data.max(dim=1)[1]
    buffer_window.pop(0)
    buffer_window.append(features)

    return LABELS[pred_index.cpu().numpy()[0]]

def analyse_realtime_video(pose_detector, LABELS, mp_to_coco_map, lstm_classifier, device):
    """Phân tích video real-time và hiển thị."""
    # video_path = r"E:\AI_core\SmartCamera\Human-Action-Recognition-main\sunt_video_2.mp4"
    video_path = 0
    cap = cv2.VideoCapture(video_path)
    buffer_window = []
    label = None

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        img = frame.copy()
        person_keypoints = extract_pose_keypoints(frame, pose_detector, mp_to_coco_map)
        if person_keypoints is not None:
            draw_keypoints(person_keypoints, img)
            features = person_keypoints[:, :2].flatten().tolist()
            label = predict_action(LABELS, lstm_classifier, buffer_window, features, device)

        if label:
            cv2.putText(img, f"Action: {label}", (10, 50), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)

        # Hiển thị video
        cv2.imshow("Real-time Action Detection", img)

        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

    cap.release()
    cv2.destroyAllWindows()

if __name__ == "__main__":
    # Mediapipe cấu hình
    mp_pose = mp.solutions.pose
    pose = mp_pose.Pose(min_detection_confidence=0.5, min_tracking_confidence=0.5)

    # Cấu hình nhãn và các thông số
    LABELS = {
        0: "JUMPING",
        1: "JUMPING_JACKS",
        2: "BOXING",
        3: "WAVING_2HANDS",
        4: "WAVING_1HAND",
        5: "CLAPPING_HANDS",
    }
    mp_to_coco_map = {
        0: "nose", 2: "left_eye", 5: "right_eye", 7: "left_ear",
        8: "right_ear", 11: "left_shoulder", 12: "right_shoulder",
        13: "left_elbow", 14: "right_elbow", 15: "left_wrist",
        16: "right_wrist", 23: "left_hip", 24: "right_hip",
        25: "left_knee", 26: "right_knee", 27: "left_ankle", 28: "right_ankle"
    }

    # Tải model LSTM
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    lstm_classifier = ActionClassificationLSTM.load_from_checkpoint("./HumanActionRecognition/models/epoch=394-step=17774.ckpt")
    lstm_classifier.to(device)
    lstm_classifier.eval()

    # Phân tích video real-time
    analyse_realtime_video(pose, LABELS, mp_to_coco_map, lstm_classifier, device)