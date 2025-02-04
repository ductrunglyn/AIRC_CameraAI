from flask import Flask, render_template, Response
from flask_socketio import SocketIO
import cv2
import pickle
from ultralytics import YOLO
import config
from multi_task_model_v2 import multy_task_model
import hand_detect
import emotion_recognition
from collections import deque
import mediapipe as mp
import torch
from HumanActionRecognition.src.lstm import ActionClassificationLSTM

app = Flask(__name__)
socketio = SocketIO(app)

# Biến toàn cục để lưu danh sách tên
name_list_global = []
action_list_global = []

def load_models():
    """Hàm load tất cả các mô hình cần thiết"""
    try:
        model_face_person = YOLO(config.YOLO_FACE_PERSON_MODEL)
        model_face_person.model.to('cuda')
    except Exception as e:
        raise RuntimeError(f"Lỗi khi load model detect_face_person: {e}")

    try:
        with open(config.FACEID_AIRC_MODEL, 'rb') as file:
            model_face_id, class_face_id = pickle.load(file)
    except Exception as e:
        raise RuntimeError(f"Lỗi khi load model face_id: {e}")

    try:
        model_emotion = emotion_recognition.load_emotion_model(config.MODEL_EMOTION_JSON, config.MODEL_EMOTION_WEIGHT)
    except Exception as e:
        raise RuntimeError(f"Lỗi khi load model emotion: {e}")

    try:
        min_detection_confidence = 0.7
        min_tracking_confidence = 0.5
        hands, keypoint_classifier = hand_detect.load_models(True, min_detection_confidence, min_tracking_confidence)
        keypoint_classifier_labels = hand_detect.read_labels(config.PATH_KEYPOINT_CLASSIFIER_LABELS)
    except Exception as e:
        raise RuntimeError(f"Lỗi khi load mô hình nhận diện hành vi tay: {e}")

    try:
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        lstm_classifier = ActionClassificationLSTM.load_from_checkpoint(config.MODEL_ACTION)
        lstm_classifier.to(device)
        lstm_classifier.eval()
    except Exception as e:
        raise RuntimeError(f"Lỗi khi load mô hình hành động LSTM: {e}")

    return (model_face_person, model_face_id, class_face_id, model_emotion, hands, keypoint_classifier, 
            keypoint_classifier_labels, lstm_classifier, device)

def process_video(cap, models):
    """Hàm xử lý video và chạy mô hình"""
    (model_face_person, model_face_id, class_face_id, model_emotion, hands, keypoint_classifier, 
     keypoint_classifier_labels, lstm_classifier, device) = models

    mp_pose = mp.solutions.pose
    pose = mp_pose.Pose(min_detection_confidence=0.5, min_tracking_confidence=0.5)

    history_length = 16
    point_history = deque(maxlen=history_length)

    while True:
        success, img = cap.read()
        if not success:
            print("Không thể đọc từ camera.")
            break

        img = cv2.resize(img, (config.SIZE_VIDEO_CAPTURE_WEIGHT, config.SIZE_VIDEO_CAPTURE_HEIGH))

        result_img, name_f_e_list, sum_f_e_list, face_boxes, name_action_list, sum_person_list, person_boxes = multy_task_model(
            img, 
            model_emotion, 
            model_face_person, 
            model_face_id, 
            class_face_id, 
            hands,
            keypoint_classifier, 
            point_history, 
            keypoint_classifier_labels, 
            conf=config.IOU_FACE_PERSON,   
            pose_detector=pose, 
            lstm_classifier=lstm_classifier, 
            LABELS=config.LABELS_ACTION, 
            device=device, 
            mp_to_coco_map=config.MP_TO_COCO_MAP,
            classes=[],
            # buffer_window=None, 
            run_faceid_emotionid=True, run_hands=False, run_action=True)

        # Cập nhật name_list_global với danh sách tên mới
        global name_list_global
        global action_list_global
        name_list_global = name_f_e_list
        action_list_global = name_action_list

        # Gửi tên tới client thông qua WebSocket
        socketio.emit('update_names', {'names': name_f_e_list})
        socketio.emit('update_names', {'names': name_action_list})

        # Chuyển đổi frame sang JPEG
        ret, buffer = cv2.imencode('.jpg', result_img)
        frame = buffer.tobytes()
        yield (b'--frame\r\n'b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')

def main():
    try:
        # Load models
        models = load_models()

        # Đường dẫn tới tệp video
        cap = cv2.VideoCapture(config.URL_CAM)

        if not cap.isOpened():
            raise RuntimeError("Không thể mở tệp video.")

        return process_video(cap, models)
    except Exception as e:
        print(e)
        return

# Trang chính, hiển thị luồng video
@app.route('/')
def index():
    return render_template('index.html')

# API trả về luồng video
@app.route('/video_feed')
def video_feed():
    return Response(main(), mimetype='multipart/x-mixed-replace; boundary=frame')

# Trang đăng nhập
@app.route('/login')
def login():
    return render_template('login.html')

# Trang đăng ký tài khoản
@app.route('/register')
def register():
    return render_template('register.html')

@app.route('/query')
def query():
    return render_template('query.html')

# Trang chính, hiển thị luồng video
@app.route('/reset-password')
def reset_password():
    return render_template('reset-password.html')

if __name__ == '__main__':
    socketio.run(app, debug=True)
