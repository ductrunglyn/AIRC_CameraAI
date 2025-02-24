from flask import Flask, render_template, Response, request, send_file, jsonify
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
# from SmartCameraDB.database.dba.frame_dba import FrameDBA
import queue
import threading
import os
import redis
import pickle
import time
from datetime import datetime
import re
import subprocess


# frame_queue = queue.Queue(maxsize=10)
app = Flask(__name__)
socketio = SocketIO(app)
# frame_dba = FrameDBA()

redis_client = redis.StrictRedis(host='localhost', port=6379, db=0)

# Biến toàn cục để lưu danh sách tên
name_list_global = []
action_list_global = []
CHUNK_DIR = 'video_chunks'
os.makedirs(CHUNK_DIR, exist_ok=True)
CHUNK_DURATION = 5  # seconds
MAX_QUEUE_SIZE = 5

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

def convert_to_ts(mp4_file):
    """Convert MP4 to TS format using FFmpeg."""
    ts_file = mp4_file.replace('.mp4', '.ts')
    try:
        subprocess.run([
            'ffmpeg', '-i', mp4_file,
            '-c:v', 'libx264',      # Use x264 for H.264 encoding
            '-c:a', 'aac',          # Use AAC for audio encoding (if applicable)
            '-f', 'mpegts',         # Force MPEG-TS format
            '-r', '30',             # Match frame rate to your input (adjust if necessary)
            '-b:v', '1M',           # Set video bitrate (optional, adjust as needed)
            '-max_muxing_queue_size', '1024', # This avoids issues with large inputs
            ts_file
        ], check=True)
        print(f"Conversion successful: {ts_file}")
    except subprocess.CalledProcessError as e:
        print(f"Error during conversion: {e}")
        return False
    return True

class FrameData:
    def __init__(self, frame, names, actions):
        self.frame = frame
        self.names = names
        self.actions = actions
        
    def serialize(self):
        return pickle.dumps(self)

    @staticmethod
    def deserialize(serialized_data):
        return pickle.loads(serialized_data)

def process_video_in_background():
    """Background thread to process video and save data to the database."""
    try:
        # Load models
        models = load_models()
        (model_face_person, model_face_id, class_face_id, model_emotion, hands, keypoint_classifier, 
        keypoint_classifier_labels, lstm_classifier, device) = models

        mp_pose = mp.solutions.pose
        pose = mp_pose.Pose(min_detection_confidence=0.5, min_tracking_confidence=0.5)
        
        history_length = 16
        point_history = deque(maxlen=history_length)

        # Initialize video capture 
        cap = cv2.VideoCapture(config.URL_CAM)
        if not cap.isOpened():
            raise RuntimeError("Cannot open video source.")

        
        chunk_filename = os.path.join(CHUNK_DIR, f"chunk_0.mp4")
        chunk_writer = None
        
        while True:
            success, img = cap.read()
            if not success:
                print("Cannot read from camera.")
                break

            img = cv2.resize(img, (config.SIZE_VIDEO_CAPTURE_WEIGHT, config.SIZE_VIDEO_CAPTURE_HEIGH))

            # Run video through models
            result_img, name_f_e_list, face_boxes, name_action_list, person_boxes = multy_task_model(
            img, model_emotion, model_face_person, model_face_id, class_face_id, 
            hands, keypoint_classifier, point_history, keypoint_classifier_labels, 
            conf=config.IOU_FACE_PERSON,   
            pose_detector=pose, 
            lstm_classifier=lstm_classifier, 
            LABELS=config.LABELS_ACTION, 
            device=device, 
            mp_to_coco_map=config.MP_TO_COCO_MAP,
            classes=[],
            run_faceid_emotionid=True, run_hands=False, run_action=True)

            
            # Save to local
            # Append frame to current chunk
            if chunk_writer is None:
                chunk_start_time = time.time()
                height, width, _ = img.shape
                chunk_filename = os.path.join(CHUNK_DIR, f"chunk_{int(chunk_start_time)}.mp4")
                fourcc = cv2.VideoWriter_fourcc(*'mp4v')
                chunk_writer = cv2.VideoWriter(chunk_filename, fourcc, 10, (width, height))
            
            chunk_writer.write(img)
            
            # Check if chunk duration has passed        
            if time.time() - chunk_start_time >= CHUNK_DURATION:
                # Save and reset for next chunk
                chunk_writer.release()  # Save the current video chunk
                print(f"Saved chunk to {chunk_filename}")
            
                convert_to_ts(chunk_filename)  # Convert .mp4 to .ts using FFmpeg
                print(f"Converted {chunk_filename} to .ts")
                chunk_writer = None  # Close and reset VideoWriter to create a new one with next chunk

            frame_data = FrameData(result_img, name_f_e_list, name_action_list)

            redis_client.lpush('frame_queue', frame_data.serialize())
            
            if redis_client.llen('frame_queue') > MAX_QUEUE_SIZE:
                redis_client.rpop('frame_queue')
            
            # print(f"[Producer] Queue ID: {id(share_queue)}")

    except Exception as e:
        print(f"Error in background processing: {e}")

def save_chunk(frames, filename):
    """Save the chunk of frames as a video file."""
    if not frames:
        return

    # Get video frame dimensions
    height, width, _ = frames[0].shape
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(filename, fourcc, 10, (width, height))

    # Write frames to the video
    for frame in frames:
        out.write(frame)

    out.release()

def generate_frames():
    """Stream frames to the client."""
    while True:
        serialized_data = redis_client.brpop('frame_queue')[1]
        frame_data = FrameData.deserialize(serialized_data)

        frame = frame_data.frame
        names = frame_data.names
        actions = frame_data.actions

        socketio.emit('update_names', {'names': names})
        socketio.emit('update_actions', {'actions': actions})
    
        ret, buffer = cv2.imencode('.jpg', frame)

        if not ret:
            continue

        frame = buffer.tobytes()
        yield (b'--frame\r\n' b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')

def load_video_from_local(start_time):
    # Fetch first video chunks between the start and end times (within the last 15 minutes)
    video_chunks = []
    
    for chunk_file in os.listdir(CHUNK_DIR):
        chunk_start_time = int(chunk_file.split('_')[1].split('.')[0])
        if chunk_start_time <= start_time <= chunk_start_time + CHUNK_DURATION:
            video_chunks.append(os.path.join(CHUNK_DIR, chunk_file))
    print("Video chunks:", len(video_chunks))
    return video_chunks[0]

def generate_video_from_chunks(video_chunks):
    for chunk in video_chunks:
        with open(chunk, 'rb') as f:
            video_data = f.read()
            yield video_data
# Trang chính, hiển thị luồng video


@app.route('/')
def index():
    return render_template('index.html')

# API trả về luồng video
# @app.route('/video_feed')
# def video_feed():
#     return Response(main(), mimetype='multipart/x-mixed-replace; boundary=frame')
@app.route('/video_feed')
def video_feed():
    """Stream frames to the client."""
    return Response(generate_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')


@app.route('/playback')
def playback():
    start_time = float(request.args.get('start_time'))
    # Determine the file path for the requested chunk
    video_chunk = load_video_from_local(start_time)
    
    if not os.path.exists(video_chunk):
        return {"error": "Video chunk not found"}, 404
    
    range_header = request.headers.get('Range', None)
    file_size = os.path.getsize(video_chunk)

    if range_header:
        # Parse the Range header
        byte_range = range_header.split('=')[1]
        range_start, range_end = byte_range.split('-')
        range_start = int(range_start)
        range_end = int(range_end) if range_end else file_size - 1

        with open(video_chunk, 'rb') as f:
            f.seek(range_start)
            data = f.read(range_end - range_start + 1)

        response = Response(data, status=206, mimetype='video/mp4')
        response.headers['Content-Range'] = f'bytes {range_start}-{range_end}/{file_size}'
        response.headers['Accept-Ranges'] = 'bytes'
        return response
    
    return send_file(video_chunk, mimetype='video/mp4')


@app.route('/test_video')
def test_video():
    return send_file('video_chunks/chunk_1734320448.mp4', mimetype='video/mp4')


# Trang đăng nhập
@app.route('/login')
def login():
    return render_template('login.html')

# Trang đăng ký tài khoản
@app.route('/register')
def register():
    return render_template('register.html')

# Trang chính, hiển thị luồng video
@app.route('/reset-password')
def reset_password():
    return render_template('reset-password.html')

if __name__ == '__main__':
    video_thread = threading.Thread(target=process_video_in_background, args=(), daemon=True)
    video_thread.start()

    
    socketio.run(app, debug=True)
