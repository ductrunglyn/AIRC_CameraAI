import cv2
import numpy as np
import tensorflow as tf
from .FaceRecognitionAIRC.src import facenet
import collections
from ..multi_task import config
import time

from modules import TF_USE_METAL

# Ẩn GPU khỏi TensorFlow — CÓ CHỦ ĐÍCH, không phải quên bật.
#
# Gói tensorflow-metal đã cài nên TF tự đẩy FaceNet sang GPU của chip M3. Nghe thì
# hợp lý, nhưng đo thực tế trên máy rảnh lại NGƯỢC: 69,4 ms mỗi khuôn mặt trên
# Metal so với 20,4 ms trên CPU — GPU chậm hơn 3,4 lần. Lý do là dữ liệu quá nhỏ
# (một ảnh 160x160, lô 1): chi phí chuyển dữ liệu sang GPU và khởi động kernel lớn
# hơn chính phép tích chập. Con số "74 ms mỗi khuôn mặt" ghi nhận trước đây chính
# là số đã bị Metal làm chậm.
#
# PHẢI gọi trước khi tạo Session, sau đó TF không đổi được nữa. Đặt TF_USE_METAL=true
# để bật lại mà đối chiếu.
if not TF_USE_METAL:
    try:
        tf.config.set_visible_devices([], "GPU")
    except Exception as e:  # TF chưa khởi tạo xong, hoặc bản không có GPU
        print(f"⚠️ Không ẩn được GPU khỏi TensorFlow: {e}")

# Khởi tạo mô hình nhận diện khuôn mặt
tf.compat.v1.disable_eager_execution()  # Tắt chế độ thực thi ngay lập tức nếu bạn đang sử dụng TF 2.x
gpu_options = tf.compat.v1.GPUOptions(per_process_gpu_memory_fraction=0.8)

# Số nhân CPU dành cho FaceNet. Phải nằm trong ConfigProto lúc tạo Session — đặt
# sau khi Session đã chạy thì TF bỏ qua. Xem modules/__init__.py để biết vì sao.
from modules import AI_NUM_THREADS

_session_config = tf.compat.v1.ConfigProto(gpu_options=gpu_options, log_device_placement=False)
if AI_NUM_THREADS:
    _session_config.intra_op_parallelism_threads = AI_NUM_THREADS
    # inter_op là số phép toán ĐỘC LẬP chạy song song. Đồ thị FaceNet gần như
    # tuần tự nên 2 là đủ; để bằng intra_op thì hai bể cộng lại vẫn ăn hết máy.
    _session_config.inter_op_parallelism_threads = max(1, AI_NUM_THREADS // 2)

sess = tf.compat.v1.Session(config=_session_config)

facenet.load_model(config.FACENET_MODEL_PATH)

# Lấy các tensor cần thiết từ đồ thị
images_placeholder = tf.compat.v1.get_default_graph().get_tensor_by_name("input:0")
embeddings = tf.compat.v1.get_default_graph().get_tensor_by_name("embeddings:0")
phase_train_placeholder = tf.compat.v1.get_default_graph().get_tensor_by_name("phase_train:0")
embedding_size = embeddings.get_shape()[1]

people_detected = set()
person_detected = collections.Counter()

def preprocess_face(face_img):
    scaled = cv2.resize(face_img, (config.INPUT_IMAGE_SIZE, config.INPUT_IMAGE_SIZE), interpolation=cv2.INTER_CUBIC)
    scaled = facenet.prewhiten(scaled)
    scaled_reshape = scaled.reshape(-1, config.INPUT_IMAGE_SIZE, config.INPUT_IMAGE_SIZE, 3)
    return scaled_reshape

def compare_faces(faces, model, class_names):
    start_time_face = time.time()  # Bắt đầu đo thời gian nhận diện khuôn mặt
    results = []

    # For face in faces:
    scaled_face = preprocess_face(faces)
    feed_dict = {images_placeholder: scaled_face, phase_train_placeholder: False}
    emb_array = sess.run(embeddings, feed_dict=feed_dict)

    predictions = model.predict_proba(emb_array)
    best_class_indices = np.argmax(predictions, axis=1)
    best_class_probabilities = predictions[np.arange(len(best_class_indices)), best_class_indices]
    best_name = class_names[best_class_indices[0]]
    results.append((best_name, best_class_probabilities[0]))

    end_time_face = time.time()  # Kết thúc đo thời gian nhận diện khuôn mặt
    face_recognition_time = end_time_face - start_time_face
    # print(f"Thời gian nhận diện khuôn mặt: {face_recognition_time:.4f} giây")

    return results