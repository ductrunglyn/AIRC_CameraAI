import os

# Tắt thông báo oneDNN và log của TF
os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'

# Imports chính
import time
import cv2
import torch
import torch.nn.functional as F
import numpy as np
import mediapipe as mp

# Định nghĩa mp_pose sau khi import mediapipe
try:
    mp_pose = mp.solutions.pose
except Exception as e:
    print(f'[ERROR] Assign mp_pose failed: {e}', flush=True)

# Import src.lstm với try/except
try:
    from src.lstm import ActionClassificationLSTM, WINDOW_SIZE
except Exception as e:
    print(f'[ERROR] Import src.lstm failed: {e}', flush=True)

# Import draw_keypoints
try:
    from src.utils import draw_keypoints
except Exception as e:
    print(f'[ERROR] Import draw_keypoints failed: {e}', flush=True)

# Khởi tạo Mediapipe Pose once
try:
    pose_detector = mp_pose.Pose(min_detection_confidence=0.5, min_tracking_confidence=0.5)
except Exception as e:
    print(f'[ERROR] Initialize pose_detector failed: {e}', flush=True)

# Các hằng số
WAIT_KEY_DELAY = 1  # ms
LABELS = {
    0: "JUMPING",
    1: "JUMPING_JACKS",
    2: "BOXING",
    3: "WAVING_2HANDS",
    4: "WAVING_1HAND",
    5: "CLAPPING_HANDS",
}
mp_to_coco_map = {0: "nose", 2: "left_eye", 5: "right_eye", 7: "left_ear",
                  8: "right_ear", 11: "left_shoulder", 12: "right_shoulder",
                  13: "left_elbow", 14: "right_elbow", 15: "left_wrist",
                  16: "right_wrist", 23: "left_hip", 24: "right_hip",
                  25: "left_knee", 26: "right_knee", 27: "left_ankle", 28: "right_ankle"}

# Định nghĩa hàm extract_pose_keypoints

def extract_pose_keypoints(frame, pose_detector):
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    results = pose_detector.process(rgb)
    if not results.pose_landmarks:
        return None
    h, w = frame.shape[:2]
    coco_keypoints = []
    for idx in mp_to_coco_map:
        kp = results.pose_landmarks.landmark[idx]
        x = min(int(kp.x * w), w - 1)
        y = min(int(kp.y * h), h - 1)
        coco_keypoints.append([x, y, kp.z])
    return torch.tensor(coco_keypoints, dtype=torch.float32)

# Định nghĩa hàm predict_action

def predict_action(lstm_classifier, buffer_window, features, device):
    if len(buffer_window) < WINDOW_SIZE:
        buffer_window.append(features)
        return None
    arr = np.array(buffer_window, dtype=np.float32)
    model_input = torch.from_numpy(arr).unsqueeze(0).to(device)
    with torch.no_grad():
        y_pred = lstm_classifier(model_input)
        prob = F.softmax(y_pred, dim=1)
        pred_idx = prob.argmax(dim=1).item()
    buffer_window.pop(0)
    buffer_window.append(features)
    return LABELS[pred_idx]

# Định nghĩa hàm analyse_realtime_video
def analyse_realtime_video(pose_detector, lstm_classifier, device, source=0):
    cap = cv2.VideoCapture(source)
    time.sleep(1.0)
    if not cap.isOpened():
        return
    cv2.namedWindow("Real-time Action Detection", cv2.WINDOW_NORMAL)
    buffer_window, label = [], None
    while True:
        ret, frame = cap.read()
        if not ret or frame is None:
            break
        img = frame.copy()
        keypts = extract_pose_keypoints(frame, pose_detector)
        if keypts is not None:
            pts_np = keypts.cpu().numpy()
            draw_keypoints(pts_np, img)
            features = pts_np[:, :2].flatten().tolist()
            label = predict_action(lstm_classifier, buffer_window, features, device)
        if label:
            cv2.putText(img, f"Action: {label}", (10, 50),
                        cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)
        cv2.imshow("Real-time Action Detection", img)
        if cv2.waitKey(WAIT_KEY_DELAY) & 0xFF == ord('q'):
            break

    cap.release()
    cv2.destroyAllWindows()


# Hàm main
def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    lstm_loaded = False
    try:
        lstm_classifier = ActionClassificationLSTM.load_from_checkpoint("models/epoch=394-step=17774.ckpt", map_location=device)
        lstm_classifier.to(device)
        lstm_classifier.eval()
        lstm_loaded = True
    except Exception as e:
        print(f'[ERROR] Load model failed: {e}', flush=True)

    # video_path = r'E:\AI_core\ComputerVision\CameraMultiTask\HumanActionRecognition\sunt_video_2.mp4'
    video_path = 0
    source = video_path if os.path.exists(video_path) else 0

    if lstm_loaded:
        analyse_realtime_video(pose_detector, lstm_classifier, device, source)

if __name__ == "__main__":
    main()
