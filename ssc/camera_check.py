import os
import cv2
from dotenv import load_dotenv

load_dotenv()

URL_CAM = os.getenv("URL_CAM")

cap = cv2.VideoCapture(URL_CAM)
while True:
    ret, frame = cap.read()
    if not ret:
        break

    cv2.imshow("Camera Feed", frame)

    if cv2.waitKey(1) & 0xFF == ord('q'):
        break