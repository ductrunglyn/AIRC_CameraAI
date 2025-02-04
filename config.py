# Web cam cần kết nối
# URL_CAM = "rtsp://admin:L22478F1@192.168.88.219:554/cam/realmonitor?channel=1&subtype=1"
URL_CAM = 0
# URL_CAM = './VideoTest/WIN_20240927_11_25_14_Pro.mp4'

# Độ phân giải cam 720p

# Weight YOLO sử dụng để phát hiện người và mặt
YOLO_FACE_PERSON_MODEL = "./Face_And_Person/best_weight/last_10k_img.pt"

# Weight FaceNet để nhận diện khuôn mặt
FACENET_MODEL_PATH = './FaceRecognitionAIRC/Models/20180402-114759.pb'
FACEID_AIRC_MODEL = './FaceRecognitionAIRC/Models/AIRC_Face.pkl'

# Đường dẫn tới mô hình và trọng số
MODEL_EMOTION_JSON = "./Face_Emotion/src/facialemotionmodel.json"
MODEL_EMOTION_WEIGHT = "./Face_Emotion/src/facialemotionmodel.h5"

# Nhãn cảm xúc
# LABELS_EMOTION = {0: "BinhThuong", 1: "Cuoi_Mim", 2: "Cuoi_Tuoi", 3: "Cuoi_Rat_Tuoi"}
LABELS_EMOTION = {0: "Angry", 1: "Disgust", 2: "Fear", 3: "Happy", 4: "Neutral", 5: "Sad", 6: "Surprise"}

# Đường dẫn đến file chứa keypoint hành vi tay
PATH_KEYPOINT_CLASSIFIER_LABELS = './HandRecognition/weight_keypoint/keypoint_classifier_label.csv'
MUSIC = './VideoTest/LeLuuLyRemix.mp3'

# Chỉ số IoU cho phát hiện người và mặt
IOU_FACE_PERSON = 0.55

# Chỉ số IoU cho nhận diện mặt
IOU_FACE_ID = 0.8
# Kích thước đầu vào cho nhận diện mặt
INPUT_IMAGE_SIZE = 150

# Mô hình nhận diện hành vi
MODEL_ACTION = "./HumanActionRecognition/models/epoch=394-step=17774.ckpt"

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

# Kích thước cửa sổ camera của win
SIZE_VIDEO_CAPTURE_WEIGHT = 900
SIZE_VIDEO_CAPTURE_HEIGH = 700

# Vị trí đường giới hạn
# LINE_POSITION = int(SIZE_VIDEO_CAPTURE_HEIGH / 2)
LINE_POSITION = 0