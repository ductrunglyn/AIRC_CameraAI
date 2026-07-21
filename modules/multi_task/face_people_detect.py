import time
import torch

# Mô hình phát hiện người và mặt
def predict_face_people(model_face_person, img, conf, classes=[]):
    start_time_face = time.time()
    device = 'cuda' if torch.cuda.is_available() else 'cpu'

    if classes:
        results = model_face_person.predict(img, classes=classes, conf=conf, device=device, verbose=False)
    else:
        results = model_face_person.predict(img, conf=conf, device=device, verbose=False)

    end_time_face = time.time()  # Kết thúc đo thời gian nhận diện khuôn mặt và người
    face_recognition_time = end_time_face - start_time_face
    # print(f"Thời gian phát hiện khuôn mặt và người: {face_recognition_time:.4f} giây")

    return results