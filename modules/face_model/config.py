import os

BASE_DIR = os.path.dirname(__file__)

# Weight YOLO sử dụng để phát hiện người và mặt
YOLO_FACE_PERSON_MODEL = os.path.join(
    BASE_DIR,
    "best_10k_img.pt"
)

# Weight FaceNet để nhận diện khuôn mặt
FACENET_MODEL_PATH = os.path.join(
    BASE_DIR,
    "Models", "20180402-114759.pb"
)
FACEID_AIRC_MODEL = os.path.join(
    BASE_DIR,
    "Models", "AIRC_Face.pkl"
)

# Chỉ số IoU cho phát hiện người và mặt
IOU_FACE_PERSON = 0.55

# Chỉ số IoU cho nhận diện mặt
IOU_FACE_ID = 0.8

# Kích thước đầu vào cho nhận diện mặt
INPUT_IMAGE_SIZE = 150

# Kích thước cửa sổ camera của win
SIZE_VIDEO_CAPTURE_WEIGHT = 900
SIZE_VIDEO_CAPTURE_HEIGH = 700
