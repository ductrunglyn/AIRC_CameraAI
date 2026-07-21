import os

BASE_DIR = os.path.dirname(__file__)

# Weight YOLO sử dụng để phát hiện người và mặt
YOLO_FACE_PERSON_MODEL = os.path.join(
    BASE_DIR,
    "Face_And_Person", "best_weight", "best_10k_img.pt"
)


# Weight FaceNet để nhận diện khuôn mặt
FACENET_MODEL_PATH = os.path.join(
    BASE_DIR,
    "FaceRecognitionAIRC", "Models", "20180402-114759.pb"
)
FACEID_AIRC_MODEL = os.path.join(
    BASE_DIR,
    "FaceRecognitionAIRC", "Models", "AIRC_Face.pkl"
)


# Mô hình nhận diện hành vi
MODEL_ACTION = os.path.join(
    BASE_DIR,
    "HumanActionRecognition", "models", "epoch=394-step=17774.ckpt"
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

# Cấu hình nhãn và các thông số
LABELS_ACTION = {
    0: "JUMPING",
    1: "JUMPING_JACKS",
    2: "BOXING",
    3: "WAVING_2HANDS",
    4: "WAVING_1HAND",
    5: "CLAPPING_HANDS",
}

MP_TO_COCO_MAP = {
    0: "nose", 2: "left_eye", 5: "right_eye", 7: "left_ear",
    8: "right_ear", 11: "left_shoulder", 12: "right_shoulder",
    13: "left_elbow", 14: "right_elbow", 15: "left_wrist",
    16: "right_wrist", 23: "left_hip", 24: "right_hip",
    25: "left_knee", 26: "right_knee", 27: "left_ankle", 28: "right_ankle"
}
