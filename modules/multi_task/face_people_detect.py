import time

import torch

from modules import resolve_torch_device

# Tính một lần rồi giữ lại: hàm này chạy mỗi khung hình, hỏi lại thiết bị mỗi lần
# là lãng phí.
#
# Chỗ này từng là điểm ghi đè âm thầm: nó tự tính device = 'cuda' nếu có, ngược
# lại 'cpu', rồi TRUYỀN THẲNG vào predict() — nên dù load_models() đã .to('mps'),
# mọi lần suy luận vẫn bị kéo ngược về CPU. Sửa mỗi load_models() là chưa đủ.
_DEVICE = resolve_torch_device()


# Mô hình phát hiện người và mặt
def predict_face_people(model_face_person, img, conf, classes=[]):
    start_time_face = time.time()
    device = _DEVICE

    if classes:
        results = model_face_person.predict(img, classes=classes, conf=conf, device=device, verbose=False)
    else:
        results = model_face_person.predict(img, conf=conf, device=device, verbose=False)

    end_time_face = time.time()  # Kết thúc đo thời gian nhận diện khuôn mặt và người
    face_recognition_time = end_time_face - start_time_face
    # print(f"Thời gian phát hiện khuôn mặt và người: {face_recognition_time:.4f} giây")

    return results