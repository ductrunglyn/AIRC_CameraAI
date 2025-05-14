import os
import pickle
import sys
import cv2
from ultralytics import YOLO
from datetime import datetime, timezone

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

import modules.face_model.config as config
from modules.face_model import face_recognition
from modules.face_model import face_people_detect

name_list_global = []

# Vẽ khung và nhãn với chỉ số khuôn mặt hoặc người
def draw_box_with_label(img, x1, y1, x2, y2, label=None, color=(0, 255, 0)):
    """Vẽ khung và nhãn trên ảnh."""
    cv2.rectangle(img, (x1, y1), (x2, y2), color, 1)
    if label is not None:
        cv2.putText(img, label, (x1, y2 + 40), cv2.FONT_HERSHEY_COMPLEX_SMALL, 1, color, 1)

# Xử lý nhận diện khuôn mặt
def process_faces(face_imgs, model_face_id, class_face_id):
    """Nhận diện khuôn mặt và cảm xúc."""
    results_face_recognition = []

    for face_img in face_imgs:
        try:
            result = face_recognition.compare_faces(face_img, model_face_id, class_face_id)
            results_face_recognition.append(result)
        except Exception as e:
            print(f"Lỗi nhận diện khuôn mặt: {e}")
            results_face_recognition.append(None)

    return results_face_recognition

def face_recognition_model(img, model_face_person, model_face_id, class_face_id, conf, classes=[], buffer_window=None):
    """Mô hình đa nhiệm."""
    name_f_e_list = []
    face_boxes = []  # Tọa độ khung của các khuôn mặt
    person_boxes = []  # Tọa độ khung của các người
    buffer_window = buffer_window if buffer_window else []

    # Phát hiện khuôn mặt và người
    try:
        results_detect_face_people = face_people_detect.predict_face_people(model_face_person, img, conf, classes)
    except Exception as e:
        print(f"Lỗi phát hiện khuôn mặt/người: {e}")
        return img, name_f_e_list, face_boxes, person_boxes

    # Phân loại đối tượng khuôn mặt và người
    for result in results_detect_face_people:
        for box in result.boxes:
            cls = int(box.cls[0])
            label = result.names[cls]
            x1, y1, x2, y2 = map(int, box.xyxy[0])

            if label == "face":
                face_boxes.append((x1, y1, x2, y2))
                name_f_e_list.append(label)  # Placeholder for face recognition result
                # draw_box_with_label(img, x1, y1, x2, y2, label=f"Face {len(face_boxes)}", color=(0, 255, 0))
            elif label == "person":
                person_boxes.append((x1, y1, x2, y2))
                # draw_box_with_label(img, x1, y1, x2, y2, label=f"Person {len(person_boxes)}", color=(0, 0, 255))

    results_face_recognition = process_faces([img[y1:y2, x1:x2] for (x1, y1, x2, y2) in face_boxes],
                                                            model_face_id, class_face_id)

    for idx, (x1, y1, x2, y2) in enumerate(face_boxes):
        if idx < len(results_face_recognition):
            name_f_e = f"Unknown"
            if results_face_recognition[idx]:
                name, prob = results_face_recognition[idx][0]
                name_f_e = f"{name}" if prob > 0.8 else name_f_e

            name_f_e_list[idx] = name_f_e
            draw_box_with_label(img, x1, y1, x2, y2, label=name_f_e, color=(0, 255, 0))

    return img, name_f_e_list, face_boxes, person_boxes


def load_models():
    """Hàm load tất cả các mô hình cần thiết"""
    try:
        print("🔍 Đang load model detect_face_person...")
        model_face_person = YOLO(config.YOLO_FACE_PERSON_MODEL)
        try:
            model_face_person.model.to('cuda')
            print("✅ Đã load model detect_face_person lên GPU")
        except Exception as e:
            print(f"⚠️ Không thể load model lên GPU, sẽ sử dụng CPU: {e}")
            model_face_person.model.to('cpu')
    except Exception as e:
        print(f"❌ Lỗi khi load model detect_face_person: {e}")
        raise RuntimeError(f"Lỗi khi load model detect_face_person: {e}")

    try:
        print("🔍 Đang load model face_id...")
        with open(config.FACEID_AIRC_MODEL, 'rb') as file:
            model_face_id, class_face_id = pickle.load(file)
        print("✅ Đã load model face_id thành công")
    except Exception as e:
        print(f"❌ Lỗi khi load model face_id: {e}")
        raise RuntimeError(f"Lỗi khi load model face_id: {e}")

    return model_face_person, model_face_id, class_face_id

def process_video(cap, models):
    """Hàm xử lý video và chạy mô hình"""
    (model_face_person, model_face_id, class_face_id) = models

    while True:
        success, img = cap.read()
        if not success:
            print("Không thể đọc từ camera.")
            break

        img = cv2.resize(img, (900, 700))

        result_img, name_f_e_list, _, _ = face_recognition_model(
            img, 
            model_face_person, 
            model_face_id,
            class_face_id,
            conf=0.55,
            classes=[])

        # Cập nhật name_list_global với danh sách tên mới
        global name_list_global
        name_list_global = name_f_e_list
        
        # print(name_list_global)

        cv2.imshow('Ok', result_img)
        if cv2.waitKey(1) & 0xFF == ord('q'):
            break

def process_frame(frame, models):
    """Xử lý một frame để nhận diện khuôn mặt và người"""
    try:
        if frame is None:
            print("⚠️ Frame rỗng")
            return []
        
        model_face_person, model_face_id, class_face_id = models
        
        # Xử lý frame
        img, name_f_e_list, face_boxes, person_boxes = face_recognition_model(
            frame, model_face_person, model_face_id, class_face_id, 
            conf=0.5, classes=[0, 1]  # 0: face, 1: person
        )

        return name_f_e_list
        
    except Exception as e:
        print(f"❌ Lỗi trong process_frame: {str(e)}")
        return []

def get_id(frame, models):
    return process_frame(frame, models)

def main():
    try:
        # Load models
        models = load_models()

        # Đường dẫn tới tệp video
        cap = cv2.VideoCapture(0)

        if not cap.isOpened():
            raise RuntimeError("Không thể mở tệp video.")

        return process_video(cap, models)
    except Exception as e:
        print(e)
        return

if __name__ == "__main__":
    main()