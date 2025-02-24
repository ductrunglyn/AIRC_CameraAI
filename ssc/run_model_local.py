import cv2
import pickle
from ultralytics import YOLO
import config
from multi_task_model_v2 import multy_task_model
import hand_detect
import emotion_recognition

from collections import deque

def main():
    try:
        # Đọc weight mô hình detect_face_person
        model_face_person = YOLO(config.YOLO_FACE_PERSON_MODEL)
        model_face_person.model.to('cuda')
    except Exception as e:
        print(f"Lỗi khi load model detect_face_person: {e}")
        return

    try:
        # Đọc weight mô hình face_id
        with open(config.FACEID_AIRC_MODEL, 'rb') as file:
            model_face_id, class_face_id = pickle.load(file)
    except Exception as e:
        print(f"Lỗi khi load model face_id: {e}")
        return
    
    try:
        # Đọc weight mô hình Emotion
        model_emotion = emotion_recognition.load_emotion_model(config.MODEL_EMOTION_JSON, config.MODEL_EMOTION_WEIGHT)
    except Exception as e:
        print(f"Lỗi khi load model emotion: {e}")
        return

    try:
        # Đọc weight mô hình nhận diện hành vi tay
        min_detection_confidence = 0.7
        min_tracking_confidence = 0.5
        hands, keypoint_classifier = hand_detect.load_models(True, min_detection_confidence, min_tracking_confidence)
        keypoint_classifier_labels = hand_detect.read_labels(config.PATH_KEYPOINT_CLASSIFIER_LABELS)
    except Exception as e:
        print(f"Lỗi khi load mô hình nhận diện hành vi tay: {e}")
        return

    try:
        # URL của camera IP hoặc sử dụng camera local
        cap = cv2.VideoCapture(r'E:\AI_core\SmartCamera\mtcnn_test_vid.mp4')
        if not cap.isOpened():
            print("Không thể kết nối tới camera.")
            return
    except Exception as e:
        print(f"Lỗi khi mở camera: {e}")
        return

    # Tiến hành chạy mô hình
    try:
        history_length = 16
        point_history = deque(maxlen=history_length)
        
        while True:
            success, img = cap.read()
            if not success:
                print("Không thể đọc từ camera.")
                break

            img = cv2.resize(img, (config.SIZE_VIDEO_CAPTURE_WEIGHT, config.SIZE_VIDEO_CAPTURE_HEIGH))
            
            # Phát hiện và vẽ hộp bao quanh khuôn mặt và người
            result_img = multy_task_model(img, model_emotion,
                model_face_person, model_face_id, class_face_id,
                hands, keypoint_classifier, point_history, keypoint_classifier_labels,
                conf=config.IOU_FACE_PERSON,
                classes=[]
            )

            # Vẽ đường giới hạn trên khung hình
            cv2.line(result_img, (0, config.LINE_POSITION), (img.shape[1], config.LINE_POSITION), (0, 255, 255), 1)

            # Hiển thị khung hình với các hộp bao quanh và tên lớp
            cv2.imshow("Image", result_img)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
    except Exception as e:
        print(f"Lỗi trong quá trình chạy mô hình: {e}")
    finally:
        cap.release()
        cv2.destroyAllWindows()

if __name__ == "__main__":
    main()




# import cv2
# import pickle
# from ultralytics import YOLO
# import config
# import multi_task_model_v1
# import multi_task_model_v2
# import hand_detect
# import emotion_detect
# from collections import deque

# def main():
#     try:
#         # Đọc weight mô hình detect_face_person
#         model_face_person = YOLO(config.YOLO_FACE_PERSON_MODEL)
#         model_face_person.model.to('cuda')
#     except Exception as e:
#         print(f"Lỗi khi load model detect_face_person: {e}")
#         return

#     try:
#         # Đọc weight mô hình face_id
#         with open(config.FACEID_AIRC_MODEL, 'rb') as file:
#             model_face_id, class_face_id = pickle.load(file)
#     except Exception as e:
#         print(f"Lỗi khi load model face_id: {e}")
#         return
    
#     try:
#         # Đọc weight mô hình Emotion
#         model_emotion = emotion_detect.load_emotion_model(config.MODEL_EMOTION_JSON, config.MODEL_EMOTION_WEIGHT)
#     except Exception as e:
#         print(f"Lỗi khi load model emotion: {e}")
#         return

#     try:
#         # Đọc weight mô hình nhận diện hành vi tay
#         min_detection_confidence = 0.7
#         min_tracking_confidence = 0.5
#         hands, keypoint_classifier = hand_detect.load_models(True, min_detection_confidence, min_tracking_confidence)
#         keypoint_classifier_labels = hand_detect.read_labels(config.PATH_KEYPOINT_CLASSIFIER_LABELS)
#     except Exception as e:
#         print(f"Lỗi khi load mô hình nhận diện hành vi tay: {e}")
#         return

#     try:
#         # Kiểm tra xem đường dẫn là file video hay URL camera
#         cap = cv2.VideoCapture(r'E:\AI_core\SmartCamera\WIN_20240927_11_25_14_Pro.mp4')
#         if not cap.isOpened():
#             print("Không thể mở video hoặc kết nối tới camera.")
#             return
#     except Exception as e:
#         print(f"Lỗi khi mở video: {e}")
#         return

#     # Khởi tạo VideoWriter để lưu video đầu ra
#     fourcc = cv2.VideoWriter_fourcc(*'mp4v')  # Bộ mã hóa video
#     out = cv2.VideoWriter('output_video.mp4', fourcc, 20.0, (config.SIZE_VIDEO_CAPTURE, config.SIZE_VIDEO_CAPTURE))  # Tạo file video

#     # Tiến hành chạy mô hình
#     try:
#         history_length = 16
#         point_history = deque(maxlen=history_length)
        
#         while True:
#             success, img = cap.read()
#             if not success:
#                 print("Không thể đọc từ camera.")
#                 break

#             img = cv2.resize(img, (config.SIZE_VIDEO_CAPTURE, config.SIZE_VIDEO_CAPTURE))

#             # Phát hiện và vẽ hộp bao quanh khuôn mặt và người
#             result_img = multi_task_model_v2.multy_task_model(img, model_emotion,
#                 model_face_person, model_face_id, class_face_id,
#                 hands, keypoint_classifier, point_history, keypoint_classifier_labels,
#                 conf=config.IOU_FACE_PERSON,
#                 classes=[]
#             )

#             # Vẽ đường giới hạn trên khung hình
#             cv2.line(result_img, (0, config.LINE_POSITION), (img.shape[1], config.LINE_POSITION), (0, 255, 255), 1)

#             # Ghi khung hình vào file video
#             out.write(result_img)

#             # Hiển thị khung hình với các hộp bao quanh và tên lớp
#             cv2.imshow("Image", result_img)
#             if cv2.waitKey(1) & 0xFF == ord("q"):
#                 break
#     except Exception as e:
#         print(f"Lỗi trong quá trình chạy mô hình: {e}")
#     finally:
#         cap.release()
#         out.release()  # Đóng file video
#         cv2.destroyAllWindows()

# if __name__ == "__main__":
#     main()
