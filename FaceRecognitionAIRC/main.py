from __future__ import absolute_import
from __future__ import division
from __future__ import print_function

import sys
import os

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), 'src')))

from imutils.video import VideoStream

import argparse
import imutils
import pickle
import cv2
from sklearn.svm import SVC
import time

from src.comapre_faces import compare_faces

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--path', help='Path of the video you want to test on.', default=0)
    args = parser.parse_args()

    WEBCAM = 0
    CLASSIFIER_PATH = './Models/AIRC_Face.pkl'

    # Load The Custom Classifier
    with open(CLASSIFIER_PATH, 'rb') as file:
        model, class_names = pickle.load(file)
    print("Custom Classifier, Successfully loaded")

    cap = VideoStream(src=WEBCAM).start()

    while (True):
        frame = cap.read()
        frame = cv2.flip(frame, 1)

        start_inference_time = time.time()

        compare_faces(frame=frame, model=model, class_names=class_names)

        end_inference_time = time.time()
        inference_time_ms = (end_inference_time - start_inference_time) * 1000
        cv2.putText(frame, f"Inference Time: {inference_time_ms:.2f}ms", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 2, cv2.LINE_AA)

        cv2.imshow('Face Recognition', frame)
        if cv2.waitKey(1) & 0xFF == ord('q'):
            break

    cap.stop()
    cv2.destroyAllWindows()

if __name__ == "__main__":
    main()