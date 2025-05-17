from __future__ import absolute_import, division, print_function
import os
import sys

current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

import tensorflow as tf
import argparse
import facenet
import pickle
import align.detect_face
import numpy as np
import cv2
import os

BASE_DIR = os.path.dirname(__file__)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--path', help='Path of the video you want to test on.', default=0)
                        # default=r"E:\AI_core\ComputerVision\CameraDiemDanh\VideoTest\test.mp4")
    args = parser.parse_args()

    MINSIZE = 20
    THRESHOLD = [0.6, 0.7, 0.7]
    FACTOR = 0.709
    INPUT_IMAGE_SIZE = 160
    CLASSIFIER_PATH = os.path.join(BASE_DIR, "Models", "facemodel.pkl")
    FACENET_MODEL_PATH = os.path.join(BASE_DIR, "Models", "20180402-114759.pb")

    # Load custom classifier
    with open(CLASSIFIER_PATH, 'rb') as file:
        model, class_names = pickle.load(file)
    print("Custom Classifier, Successfully loaded")

    current_output_file = None
    current_chunk_index = None

    with tf.Graph().as_default():
        gpu_options = tf.compat.v1.GPUOptions(allow_growth=True)
        sess = tf.compat.v1.Session(config=tf.compat.v1.ConfigProto(gpu_options=gpu_options))
        
        with sess.as_default():
            print('Loading feature extraction model')
            facenet.load_model(FACENET_MODEL_PATH)

            images_placeholder = tf.compat.v1.get_default_graph().get_tensor_by_name("input:0")
            embeddings = tf.compat.v1.get_default_graph().get_tensor_by_name("embeddings:0")
            phase_train_placeholder = tf.compat.v1.get_default_graph().get_tensor_by_name("phase_train:0")

            # Load MTCNN model
            pnet, rnet, onet = align.detect_face.create_mtcnn(sess, None)
            cap = cv2.VideoCapture(args.path)
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
            cap.set(cv2.CAP_PROP_FPS, 30)

            frame_counter = 0  # Biến đếm frame
            while cap.isOpened():
                ret, frame = cap.read()
                frame_counter += 1
                if not ret:
                    break

                # Mở file mới nếu bắt đầu 1 chunk 50 frame mới
                chunk_index = (frame_counter - 1) // 50 + 1
                if current_chunk_index != chunk_index:
                    if current_output_file is not None:
                        current_output_file.close()
                    file_name = f"./Output/output_{chunk_index}.txt"
                    current_output_file = open(file_name, "w", encoding="utf-8")
                    current_chunk_index = chunk_index

                bounding_boxes, _ = align.detect_face.detect_face(
                    frame, MINSIZE, pnet, rnet, onet, THRESHOLD, FACTOR
                )

                faces_found = bounding_boxes.shape[0]
                face_results = []  # Lưu thông tin khuôn mặt của frame hiện tại

                if faces_found > 0:
                    face_batches = np.zeros((faces_found, INPUT_IMAGE_SIZE, INPUT_IMAGE_SIZE, 3))
                    bbs = bounding_boxes[:, :4].astype(int)
                    
                    for i, bb in enumerate(bbs):
                        cropped = frame[bb[1]:bb[3], bb[0]:bb[2]]
                        scaled = cv2.resize(cropped, (INPUT_IMAGE_SIZE, INPUT_IMAGE_SIZE))
                        face_batches[i] = facenet.prewhiten(scaled)

                    feed_dict = {images_placeholder: face_batches, phase_train_placeholder: False}
                    emb_array = sess.run(embeddings, feed_dict=feed_dict)

                    predictions = model.predict_proba(emb_array)
                    best_class_indices = np.argmax(predictions, axis=1)
                    best_class_probabilities = predictions[np.arange(len(best_class_indices)), best_class_indices]

                    for i, bb in enumerate(bbs):
                        if best_class_probabilities[i] > 0.75:
                            best_name = class_names[best_class_indices[i]]
                            face_results.append(f"({best_name}, {bb.tolist()})")
                            # Vẽ bounding box và tên trên frame (nếu cần hiển thị)\n
                            cv2.rectangle(frame, (bb[0], bb[1]), (bb[2], bb[3]), (0, 255, 0), 2)
                            cv2.putText(frame, best_name, (bb[0], bb[3] + 20),
                                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)

                # Lưu thông tin của frame nếu có khuôn mặt đạt điều kiện (probability > 0.75)
                if face_results:
                    output_line = f"Frame {frame_counter}: " + ", ".join(face_results) + "\n"
                    current_output_file.write(output_line)
                    print(output_line.strip())
                
                cv2.imshow('Face Recognition', frame)
                if cv2.waitKey(1) & 0xFF == ord('q'):
                    break
            
            cap.release()
            cv2.destroyAllWindows()
            if current_output_file is not None:
                current_output_file.close()

if __name__ == "__main__":
    main()
