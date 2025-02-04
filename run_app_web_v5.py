import json
from queue import Queue
import queue
from bson import ObjectId
from flask import Flask, jsonify, render_template, Response, request
from flask_socketio import SocketIO
import os
import cv2
import pickle
import time
import threading
from ultralytics import YOLO
import config
from multi_task_model_v2 import multy_task_model
import hand_detect
import emotion_recognition
from collections import deque
import mediapipe as mp
import torch
from HumanActionRecognition.src.lstm import ActionClassificationLSTM

from database.dba.video_chunk_dba import VideoChunkDBA
from database.dba.frame_dba import FrameDBA
from database.dbo.video_chunk_dbo import VideoChunkDBO
from database.dbo.frame_dbo import FrameDBO, FaceDBO, PersonDBO
from datetime import datetime, timedelta, timezone
from helpers.mapper import parse_model_output

app = Flask(__name__)
socketio = SocketIO(app)

# Biến toàn cục để lưu danh sách tên
name_list_global = []
action_list_global = []
video_chunk_dba = VideoChunkDBA()
frame_dba = FrameDBA()
processing_lock = threading.Lock()
chunk_save_queue = queue.Queue()
current_frame = None
list_frame = []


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

def detection_model(frame, models, pose, point_history):
    """ Simulate a detection model with variable processing time """
    # Read generated data from faces.jsonl
    (model_face_person, model_face_id, class_face_id, model_emotion, hands, keypoint_classifier, 
     keypoint_classifier_labels, lstm_classifier, device) = models
    
    frame = cv2.resize(frame, (config.SIZE_VIDEO_CAPTURE_WEIGHT, config.SIZE_VIDEO_CAPTURE_HEIGH))

    result_img, name_f_e_list, face_boxes, name_action_list, person_boxes = multy_task_model(
            frame, model_emotion, model_face_person, model_face_id, class_face_id, 
            hands, keypoint_classifier, point_history, keypoint_classifier_labels, 
            conf=config.IOU_FACE_PERSON,   
            pose_detector=pose, 
            lstm_classifier=lstm_classifier, 
            LABELS=config.LABELS_ACTION, 
            device=device, 
            mp_to_coco_map=config.MP_TO_COCO_MAP,
            classes=[],
            run_faceid_emotionid=True, run_hands=False, run_action=True)
    
    model_output = f"{name_f_e_list} - {len(name_f_e_list)} - {face_boxes} - {name_action_list} - {len(name_action_list)} - {person_boxes}"
    print(model_output)
    global current_frame
    current_frame = result_img
    
    global name_list_global
    global action_list_global
    name_list_global = name_f_e_list
    action_list_global = name_action_list

    # Gửi tên tới client thông qua WebSocket
    socketio.emit('update_names', {'names': name_f_e_list})
    socketio.emit('update_actions', {'actions': name_action_list})
    
    persons, faces = parse_model_output(model_output)
    return persons, faces, result_img

def save_video_chunk_to_db(video_chunk: VideoChunkDBO) -> ObjectId:
    """ Save the video chunk (binary data) to the database using VideoChunkDBA """
    try:
        # Insert the video chunk and its metadata into the database
        chunk_id = video_chunk_dba.insert_one(video_chunk)
        return chunk_id
    except Exception as e:
        print(f"Error saving video chunk to DB: {e}")
        print("ye, error")
        return None

def save_chunks_worker():
    while True:
        # Get the next chunk from the queue
        print("Worker running, waiting for chunks...")
        video_chunk_dbo = chunk_save_queue.get()
        
        # video_chunk_dbo = chunk_save_queue.get()
        
        if video_chunk_dbo is None:
            print("None received in queue, skipping.")
            continue 
        try:
            # Save the chunk to the database
            FrameDBA().insert_many(list_frame)
            list_frame.clear()
            chunk_id = save_video_chunk_to_db(video_chunk_dbo)
            if chunk_id:
                print(f"Background saved chunk with ID {chunk_id}")
            else:
                print(f"Error saving chunk {video_chunk_dbo.chunk_number}")
        except Exception as e:
            print(f"Error saving video chunk to DB: {e}")

def save_frame_to_db(frame_dbo: FrameDBO) -> ObjectId:
    """ Save the frame detection results to the database using FrameDBA """
    try:
        # Insert the frame detection data into the database
        frame_id = frame_dba.insert_one(frame_dbo)
        return frame_id 
    except Exception as e:
        print(f"Error saving frame data to DB: {e}")
        return None

def process_frame(frame, frame_number, chunk_number, models, pose, point_history):
    """ Process a single frame through the detection model """
    
    with processing_lock:  # Ensure only one frame is processed at a time
        # print("Processing frame")
        # persons, faces = detection_model(frame)
        persons, faces, result_img = detection_model(frame, models, pose, point_history)
        # Create FrameDBO object for this frame
        frame_dbo = FrameDBO(
            chunk_number=chunk_number,
            frame_number=frame_number,
            timestamp=datetime.now(),
            persons=persons,
            faces=faces
        )
        
        list_frame.append(frame_dbo)
        # print(f"Processed frame {frame_number}")

def process_video(cap, models):
    """Hàm xử lý video và chạy mô hình"""
    # (model_face_person, model_face_id, class_face_id, model_emotion, hands, keypoint_classifier, 
    #  keypoint_classifier_labels, lstm_classifier, device) = models
    saving_thread = threading.Thread(target=save_chunks_worker, daemon=True)
    saving_thread.start()
    mp_pose = mp.solutions.pose
    pose = mp_pose.Pose(min_detection_confidence=0.5, min_tracking_confidence=0.5)

    history_length = 16
    point_history = deque(maxlen=history_length)
    
    # Tạo thư mục lưu video nếu chưa tồn tại
    video_folder = "VideoLocal"
    if not os.path.exists(video_folder):
        os.makedirs(video_folder)
        
    chunk_data = b""
    chunk_number = 0
    frame_idx = 0
    fps = int(cap.get(cv2.CAP_PROP_FPS)) 
    start_time = datetime.now()
    video_id = "test"
    frame_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    frame_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    video_writer = None
    chunk_duration = 10
    
    while True:
        success, frame = cap.read()
        if not success:
            print("Không thể đọc từ camera.")
            break

        # img = cv2.resize(frame, (config.SIZE_VIDEO_CAPTURE_WEIGHT, config.SIZE_VIDEO_CAPTURE_HEIGH))
        
        if video_writer is None:
            chunk_filename = f"chunk_{video_id}_{chunk_number}.mp4"
            video_writer = cv2.VideoWriter(
                chunk_filename,
                cv2.VideoWriter_fourcc(*'mp4v'),  # Codec
                fps,
                (frame_width, frame_height)
            )
            print(f"Initializing VideoWriter with resolution: {frame_width}x{frame_height}, FPS: {fps}")
            
        # Write the frame to the current video chunk
        video_writer.write(frame)
        
        if not processing_lock.locked():
            threading.Thread(target=process_frame, args=(frame, frame_idx, chunk_number, models, pose, point_history)).start()

        frame_idx += 1
        
        if start_time is not None:
            elapsed_time = datetime.now() - start_time
            if elapsed_time.total_seconds() >= chunk_duration:
                video_writer.release()
                
                with open(chunk_filename, "rb") as chunk_file:
                    chunk_data = chunk_file.read()
                    print(f"Chunk size: {len(chunk_data)} bytes")
                    
                video_chunk = VideoChunkDBO( 
                    video_id=video_id,
                    chunk_number=chunk_number,
                    start_time=start_time,
                    end_time=datetime.now(),
                    frame_rate=fps,
                    chunk_data=chunk_data
                )
                chunk_save_queue.put(video_chunk)
                chunk_number += 1
                frame_idx = 0
                start_time = datetime.now()
                video_writer = None                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  
                os.remove(chunk_filename)                  
              
        global current_frame  
        if current_frame is not None: 
            result_img = current_frame
            current_frame = None
            ret, buffer = cv2.imencode('.jpg', result_img)
            frame = buffer.tobytes()
            yield (b'--frame\r\n'b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')   
        # frame_interval = 1/15 
        # time.sleep(frame_interval)
    # thread_save_video.join()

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

#######

def find_video_chunk(condition):
    """Truy vấn video chunk dựa vào điều kiện."""
    try:
        chunk = video_chunk_dba.find_one(condition)
        return chunk
    except Exception as e:
        print(f"Lỗi khi truy xuất video chunk từ DB: {e}")
        return None

def find_metadata(condition):
    try:
        metadata_list = frame_dba.find_many(condition=condition, n=999)
        return metadata_list

    except Exception as e:
        print(f"Lỗi khi truy xuất metadata từ DB: {e}")
        return None

def video_loader(video_queue, metadata_queue, stop_event, initial_time, interval):
    """Luồng riêng để tải video vào hàng đợi."""
    time_to_search = initial_time
    while not stop_event.is_set():
        if video_queue.qsize() < video_queue.maxsize:
            video_condition = {
                "start_time": {"$lte": time_to_search},
                "end_time": {"$gte": time_to_search}
            }
            chunk = find_video_chunk(video_condition)

            if chunk and isinstance(chunk, VideoChunkDBO):
                video_queue.put(chunk)
                print(f"Thêm video chunk vào hàng đợi tại thời gian: {time_to_search}")

                if metadata_queue.qsize() < metadata_queue.maxsize:
                    metadata_condition = {"chunk_number": chunk.chunk_number}
                    metadata = find_metadata(metadata_condition)

                    if metadata and any(isinstance(item, FrameDBO) for item in metadata):
                        metadata_queue.put(metadata)
                        print(f"Thêm metadata vào hàng đợi tại chunk: {chunk.chunk_number}")
                    else: 
                        print(f"Không tìm thấy metadata tại chunk: {chunk.chunk_number}")
                        time.sleep(1)  # Chờ trước khi thử lại

                time_to_search += interval
            else:
                print(f"Không tìm thấy video chunk tại thời gian: {time_to_search}")
                time.sleep(1)  # Chờ trước khi thử lại
        else:
            time.sleep(1)  # Tạm dừng khi hàng đợi đã đầy

# Hàm chuyển đổi dữ liệu thành JSON
def convert_frame_to_json(frame: FrameDBO) -> str:
    """
    Hàm này nhận đối tượng FrameDBO làm tham số đầu vào và trả về chuỗi JSON.
    """
    def serialize(obj):
        if isinstance(obj, datetime):
            return obj.isoformat()
        elif isinstance(obj, ObjectId):
            return str(obj)  # Chuyển ObjectId thành chuỗi
        elif hasattr(obj, "dict"):
            return obj.dict()  # Chuyển các đối tượng có phương thức dict() thành từ điển
        raise TypeError(f"Không tuần tự hóa được đối tượng {type(obj)}")
    
    # Chuyển đối tượng FrameDBO thành từ điển
    frame_dict = frame.dict()
    # Chuyển từ điển thành chuỗi JSON
    frame_json = json.dumps(frame_dict, default=serialize, indent=4)
    return frame_json

def show_video_query(initial_time):
    """Tạo luồng phát video từ hàng đợi."""
    # Thời gian ban đầu
    # initial_time = datetime(2024, 12, 19, 15, 34, 41, 767000)
    interval = timedelta(seconds=10)

    # Hàng đợi lưu giữ video chunks
    video_queue = Queue(maxsize=5)
    metadata_queue = Queue(maxsize=5)

    # Biến điều khiển luồng
    stop_event = threading.Event()

    # Tạo luồng tải video
    loader_thread = threading.Thread(
        target=video_loader, 
        args=(video_queue, metadata_queue, stop_event, initial_time, interval), 
        daemon=True
    )
    loader_thread.start()
    time.sleep(1)

    
    try:
        while True:
            if video_queue.empty():
                print("Đang chờ video trong hàng đợi...")
                # if metadata_queue.empty():
                #     print("Đang chờ metadata trong hàng đợi...")
                time.sleep(1)
                continue

            chunk = video_queue.get()
            metadata = metadata_queue.get()
            frame_video_index = -1
            try:
                chunk_data = chunk.chunk_data
                metadata_list = metadata

                # Lưu chunk vào file tạm
                tmp_file_path = os.path.join("video_chunk.mp4")
                with open(tmp_file_path, 'wb') as tmp_file:
                    tmp_file.write(chunk_data)
                    print(f"Lưu video chunk vào file tạm: {tmp_file_path}")

                # Phát video từ file tạm
                cap = cv2.VideoCapture(tmp_file_path)
                if not cap.isOpened():
                    print(f"Lỗi mở video từ file tạm: {tmp_file_path}")
                    continue

                # Lấy FPS từ video
                fps = cap.get(cv2.CAP_PROP_FPS)
                if fps <= 0:
                    fps = 30  # Giả định FPS nếu không xác định được
                frame_interval = 1 / fps

                while True:
                    ret, frame = cap.read()
                    frame_video_index += 1
                    # print()
                    if not ret:
                        break
                    # Map metadata và frame
                    if metadata:
                        check_frame = metadata_list[0].frame_number
                        if frame_video_index == check_frame:
                            # Lấy metadata cho frame hiện tại (tương ứng với index của frame)
                            frame_metadata = metadata_list.pop(0)  # Lấy phần tử đầu tiên và xóa nó khỏi list
                            # print('_>_>_>_>_>', len(metadata_list), '<<<<<<<<<<<<<<<<')
                            # Khởi tạo đối tượng FrameDBO từ dữ liệu frame_metadata

                            frame_data = FrameDBO(
                                id=frame_metadata.id,
                                chunk_number=frame_metadata.chunk_number,
                                frame_number=frame_metadata.frame_number,
                                timestamp=frame_metadata.timestamp,
                                persons=[PersonDBO(**person.dict()) for person in frame_metadata.persons],
                                faces=[FaceDBO(**face.dict()) for face in frame_metadata.faces]
                            )
                            frame_json_str = convert_frame_to_json(frame_data)
                            # print(frame_json_str)
                            
                            # Gửi metadata cho client qua WebSocket
                            socketio.emit('update_metadata', {'frame_metadata': frame_json_str})

                    # Mã hóa frame thành JPEG
                    _, buffer = cv2.imencode('.jpg', frame)
                    frame_bytes = buffer.tobytes()

                    # Trả về frame dưới dạng luồng
                    yield (b'--frame\r\n'
                           b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
                    # socketio.emit('video_frame', {'frame': frame_bytes})
                    # Đồng bộ tốc độ phát với FPS gốc
                    time.sleep(frame_interval)

                # Giải phóng và xóa file tạm
                cap.release()
                os.remove(tmp_file_path)

            except Exception as e:
                print(f"Lỗi xử lý chunk: {e}")

    except GeneratorExit:
        print("Kết thúc phát video.")
        stop_event.set()  # Yêu cầu dừng luồng tải

    finally:
        # Đảm bảo dọn dẹp
        stop_event.set()
        loader_thread.join()
        # os.remove(tmp_file_path)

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

# Trang query
@app.route('/query')
def query():
    return render_template('query.html')

# Trang query
# @app.route('/show_query')
# def show_query():
#     return Response(show_video_query(), mimetype='multipart/x-mixed-replace; boundary=frame')
# @app.route('/show_query', methods=['POST'])
# def show_query():
#     data = request.get_json()
#     datetime_str = data.get('datetime')

#     if datetime_str:
#         # Chuyển đổi định dạng từ datetime(yyyy, mm, dd, hh, mm, ss, ms) sang datetime object
#         datetime_str = datetime_str.replace("datetime(", "").replace(")", "")
#         datetime_values = list(map(int, datetime_str.split(", ")))
#         initial_time = datetime(*datetime_values)

#         return Response(show_video_query(initial_time), mimetype='multipart/x-mixed-replace; boundary=frame')
#     else:
#         return {"error": "No datetime provided"}, 400

# @app.route('/show_query')
# def handle_video_request(data):
#     """Xử lý yêu cầu phát video từ frontend."""
#     datetime_str = data.get('datetime')

#     if datetime_str:
#         # Chuyển đổi định dạng từ datetime(yyyy, mm, dd, hh, mm, ss, ms) sang datetime object
#         datetime_str = datetime_str.replace("datetime(", "").replace(")", "")
#         datetime_values = list(map(int, datetime_str.split(", ")))
#         initial_time = datetime(*datetime_values)

#         # Bắt đầu phát video với thời gian ban đầu
#         show_video_query(initial_time)
#     else:
#         socketio.emit('error', {'message': 'No datetime provided'})

@app.route('/show_query', methods=['GET'])
def show_query():
    try:
        # Extract datetime from query parameters
        datetime_str = request.args.get('datetime')
        
        if not datetime_str:
            return jsonify({"error": "No datetime provided"}), 400
        
        try:
            # Convert from "datetime(yyyy, mm, dd, hh, mm, ss, ms)" to datetime object
            datetime_str = datetime_str.replace("datetime(", "").replace(")", "")
            datetime_values = list(map(int, datetime_str.split(", ")))
            initial_time = datetime(*datetime_values)
        except Exception as e:
            return jsonify({"error": "Invalid datetime format"}), 400

        # Respond with video stream
        return Response(
            show_video_query(initial_time),
            mimetype='multipart/x-mixed-replace; boundary=frame'
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# Trang đăng ký tài khoản
@app.route('/register')
def register():
    return render_template('register.html')

# Trang chính, hiển thị luồng video
@app.route('/reset-password')
def reset_password():
    return render_template('reset-password.html')

if __name__ == '__main__':
    print(f"Backend đang được sử dụng: {socketio.server.eio.async_mode}")
    socketio.run(app, debug=True)
    