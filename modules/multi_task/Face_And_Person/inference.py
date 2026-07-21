from ultralytics import YOLO
import cv2
import torch
print(torch.cuda.is_available())
# Define the source: 0 for webcam or the path to your video file
VIDEO_SOURCE = 0  # Use "samples/v1.mp4" for a video file
VIDEO_FILE = "data_ext/people.mp4"
# Open a connection to the webcam (default camera index is 0)
url = "rtsp://admin:L22478F1@192.168.88.141:554/cam/realmonitor?channel=1&subtype=1"
# Initialize video capture
cap = cv2.VideoCapture(url)


# Initialize video writer
output_file = "output.mp4"
fourcc = cv2.VideoWriter_fourcc(*'mp4v')  # Codec for .mp4
out = cv2.VideoWriter(output_file, fourcc, 20, (640, 640))

frame_count = 0

# Load the YOLO model
chosen_model = YOLO(r"E:\AI_core\ComputerVision\CameraMultiTask\Face_And_Person\best_weight\best_10k_img.pt")  # Adjust model version as needed
chosen_model.to('cuda')


def predict(chosen_model, img, conf=0.4):
    results = chosen_model.predict(img, conf=conf, device='cpu', stream=True)
    return results


def predict_and_detect(chosen_model, img, conf=0.4):
    results = predict(chosen_model, img, conf)
    for result in results:
        for box in result.boxes:
            # if label is person make the box green
            if result.names[int(box.cls[0])] == "face":
                confidence = box.conf[0]
                cv2.rectangle(img, (int(box.xyxy[0][0]), int(box.xyxy[0][1])),
                              (int(box.xyxy[0][2]), int(box.xyxy[0][3])), (0, 255, 0), 1)
                # cv2.putText(img, f"{result.names[int(box.cls[0])]}:{confidence:.2f}",
                #             (int(box.xyxy[0][0]), int(box.xyxy[0][1]) - 10),
                #             cv2.FONT_HERSHEY_COMPLEX_SMALL, 1, (0, 255, 0), 2)
            if result.names[int(box.cls[0])] == "person":
                confidence = box.conf[0]
                cv2.rectangle(img, (int(box.xyxy[0][0]), int(box.xyxy[0][1])),
                              (int(box.xyxy[0][2]), int(box.xyxy[0][3])), (0, 0, 255), 1)
                # cv2.putText(img, f"{result.names[int(box.cls[0])]}:{confidence:.2f}",
                #             (int(box.xyxy[0][0]), int(box.xyxy[0][1]) - 10),
                #             cv2.FONT_HERSHEY_COMPLEX_SMALL, 1, (0, 0, 255), 2)
    return img, results


while True:
    success, img = cap.read()

    if not success:
        break

    # Skip frames to speed up processing
    frame_count += 1
    img = cv2.resize(img, (640, 640))
    result_img, _ = predict_and_detect(chosen_model, img, conf=0.4)

    # Write the processed frame to the video writer
    out.write(result_img)

    # Display the frame with bounding boxes
    cv2.imshow("Image", result_img)

    if cv2.waitKey(1) & 0xFF == ord("q"):
        break

# Release video writer and capture objects
cap.release()
# out.release()
cv2.destroyAllWindows()

