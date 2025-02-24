import cv2
import csv
import copy
import mediapipe as mp
from HandRecognition.keypoint_classifier import KeyPointClassifier
from HandRecognition.hand_funtion import *
import config
import time
import pygame

# Khởi tạo pygame và tải file nhạc
pygame.mixer.init()
pygame.mixer.music.load(config.MUSIC)

# Cờ để theo dõi trạng thái nhạc và trình tự cử chỉ
music_playing = False
open_ready = False
close_ready = False

# Mô hình phát hiện chuyển động tay
def load_models(use_static_image_mode, min_detection_confidence, min_tracking_confidence):
    mp_hands = mp.solutions.hands
    hands = mp_hands.Hands(
        static_image_mode=use_static_image_mode,
        max_num_hands=1,
        min_detection_confidence=min_detection_confidence,
        min_tracking_confidence=min_tracking_confidence,
    )
    keypoint_classifier = KeyPointClassifier()
    return hands, keypoint_classifier

def read_labels(file_path):
    with open(file_path, encoding='utf-8-sig') as f:
        keypoint_classifier_labels = csv.reader(f)
        return [row[0] for row in keypoint_classifier_labels]

def hand_detection(image, hands, keypoint_classifier, point_history, keypoint_classifier_labels, use_brect):
    global music_playing, open_ready, close_ready  # Sử dụng biến toàn cục để theo dõi trạng thái nhạc và trình tự cử chỉ

    start_time_hand = time.time()  # Bắt đầu đo thời gian nhận diện tay

    image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    image_rgb.flags.writeable = False
    results = hands.process(image_rgb)
    image_rgb.flags.writeable = True

    hand_label = None  # Biến để lưu trữ tên nhãn của hành vi tay
    debug_image = image.copy()  # Chỉ sao chép khi cần thiết

    if results.multi_hand_landmarks is not None:
        for hand_landmarks, handedness in zip(results.multi_hand_landmarks, results.multi_handedness):
            # Tính toán bounding rectangle và danh sách landmarks
            brect = calc_bounding_rect(debug_image, hand_landmarks)
            landmark_list = calc_landmark_list(debug_image, hand_landmarks)

            # Kiểm tra điểm cao nhất của tay có nằm dưới đường giới hạn không
            highest_point_y = min(landmark[1] for landmark in landmark_list)
            if highest_point_y > config.LINE_POSITION:
                # Nếu điểm nằm dưới đường giới hạn, tiếp tục phân loại
                pre_processed_landmark_list = pre_process_landmark(landmark_list)
                hand_sign_id = keypoint_classifier(pre_processed_landmark_list)

                # Lưu tên nhãn hành vi tay
                hand_label = keypoint_classifier_labels[hand_sign_id]

                if hand_sign_id == 2:  # Cử chỉ Point
                    point_history.append(landmark_list[8])
                else:
                    point_history.append([0, 0])

                # Chỉ vẽ lên debug_image nếu có hành động
                debug_image = draw_bounding_rect(use_brect, debug_image, brect)
                debug_image = draw_landmarks(debug_image, landmark_list)
                debug_image = draw_info_text(debug_image, brect, handedness, hand_label)
            else:
                # Nếu tay ở trên đường giới hạn, xóa lịch sử điểm
                point_history.append([0, 0])

    # Kiểm tra trình tự cử chỉ để bật/tắt nhạc
    if hand_label == "Open":
        open_ready = True  # Đánh dấu rằng "Open" đã được nhận diện
    elif hand_label == "Close":
        close_ready = True  # Đánh dấu rằng "Close" đã được nhận diện
    elif hand_label == "OK":
        if open_ready and not music_playing:
            pygame.mixer.music.play(-1)  # Phát nhạc lặp lại vô hạn
            music_playing = True  # Đánh dấu rằng nhạc đang được phát
            open_ready = False  # Reset cờ
        elif close_ready and music_playing:
            pygame.mixer.music.stop()  # Dừng phát nhạc
            music_playing = False  # Đánh dấu rằng nhạc đã ngừng
            close_ready = False  # Reset cờ

    debug_image = draw_point_history(debug_image, point_history)

    end_time_hand = time.time()  # Kết thúc đo thời gian nhận diện tay
    hand_recognition_time = end_time_hand - start_time_hand
    print(f"Thời gian nhận diện tay: {hand_recognition_time:.4f} giây")

    return debug_image
