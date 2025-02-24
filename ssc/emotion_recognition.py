import cv2
from keras.api.models import model_from_json
import numpy as np
import time

def load_emotion_model(model_json_path, model_weights_path):
    """Load and return the emotion recognition model."""
    with open(model_json_path, "r") as json_file:
        model_json = json_file.read()
    model = model_from_json(model_json)
    model.load_weights(model_weights_path)
    return model

def extract_features(image):
    """Preprocess the image and return the extracted features."""
    feature = np.array(image)
    feature = feature.reshape(1, 48, 48, 1)
    return feature / 255.0

def predict_emotion(model, roi):
    """Predict the emotion from the region of interest (ROI) and print the label."""
    img = extract_features(roi)
    pred = model.predict(img)
    emotion_idx = pred.argmax()
    return emotion_idx

def run_emotion(im, labels, model):
    # Chuyển đổi ảnh sang thang độ xám và thay đổi kích thước
    roi = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    roi = cv2.resize(roi, (48, 48))

    start_time_face = time.time()  # Bắt đầu đo thời gian nhận diện cảm xúc

    # Dự đoán cảm xúc
    emotion_idx = predict_emotion(model, roi)
    prediction_label = labels[emotion_idx]

    end_time_face = time.time()  # Kết thúc đo thời gian nhận diện cảm xúc
    face_emotion_time = end_time_face - start_time_face
    print(f"Thời gian nhận diện cảm xúc: {face_emotion_time:.4f} giây")
    
    return prediction_label