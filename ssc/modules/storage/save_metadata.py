from datetime import datetime
import os
import sys
from bson import ObjectId

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from logger.logger import Logger

from database.dbo.camera_dbo import CameraDBO
from database.dbo.person_dbo import PersonDBO
from database.dbo.detection_dbo import DetectionDBO
from database.dbo.video_dbo import VideoDBO
from database.dbo.detection_dbo import CameraSSDBO as CameraSS_Detection
from database.dbo.detection_dbo import PersonSSDBO
from database.dbo.video_dbo import CameraSSDBO as CameraSS_Video
from database.dbo.video_dbo import DetectionsSSDBO

from database.dba.camera_dba import CameraDBA
from database.dba.person_dba import PersonDBA
from database.dba.video_dba import VideoDBA
from database.dba.detection_dba import DetectionDBA

camera_dba = CameraDBA()
person_dba = PersonDBA()
video_dba = VideoDBA()
detection_dba = DetectionDBA()

# Camera
def create_camera(ip_address: str, connection_url: str, location: str, resolution: str, fps: int, status: str, camera_id: str = None) -> CameraDBO:
    return CameraDBO(
        # camera_id=ObjectId(camera_id),
        ip_address=ip_address,
        connection_url=connection_url,
        location=location,
        resolution=resolution,
        fps=fps,
        status=status
    )

def save_camera(camera: CameraDBO) -> ObjectId:
    try:
        inserted_id = camera_dba.insert_one(camera)
        if inserted_id:
            return inserted_id
        else:
            Logger("save_camera").log_error("Failed to insert camera.")
            return None
    except Exception as e:
        Logger("save_camera").log_error(f"Exception: {e}")
        return None

# Person
def create_person(person_name: str, birth_date: datetime, email: str, phone_number: str, face_feature: list[float], person_id: str = None) -> PersonDBO:
    return PersonDBO(
        # person_id=person_id,
        person_name=person_name,
        birth_date=birth_date,
        email=email,
        phone_number=phone_number,
        face_feature=face_feature
    )

def save_person(person: PersonDBO) -> ObjectId:
    try:
        inserted_id = person_dba.insert_one(person)
        if inserted_id:
            return inserted_id
        else:
            Logger("save_person").log_error("Failed to insert person.")
            return None
    except Exception as e:
        Logger("save_person").log_error(f"Exception: {e}")
        return None

# Video
def create_video(start_time: datetime = None, end_time: datetime = None, url: str = None, camera_id: str = None, detection_ids: list[str] = None) -> VideoDBO:
    # 🔍 Tìm camera trong MongoDB
    camera_data = camera_dba.find_one({"_id": ObjectId(camera_id)})
    if not camera_data:
        raise ValueError("Camera not found")
    
    # 🔍 Tìm danh sách người từ `detection_ids`
    detections_data = list(detection_dba.find_by_ids([ObjectId(pid) for pid in detection_ids]))
    
    # Chuyển đổi dữ liệu camera và person thành `CameraSSDBO` và `PersonSSDBO`
    camera = CameraSS_Video(camera_id=ObjectId(camera_data.id), ip_address=camera_data.ip_address, location=camera_data.location)
    detections = [DetectionsSSDBO(detection_id=ObjectId(detection.id), detection_time=detection.detection_time) for detection in detections_data]
    
    return VideoDBO(
        # video_id=video_id,
        camera=camera,
        start_time=start_time,
        end_time=end_time,
        url=url,
        detections=detections,
    )

def save_video(video: VideoDBO) -> ObjectId:
    try:
        inserted_id = video_dba.insert_one(video)
        if inserted_id:
            return inserted_id
        else:
            Logger("save_video").log_error("Failed to insert video.")
            return None
    except Exception as e:
        Logger("save_video").log_error(f"Exception: {e}")
        return None

def create_detection(id_video: str, detection_time: datetime, bounding_box: tuple[int, int, int, int], confidence: float, camera_id: str = None, person_ids: list[str] = None) -> DetectionDBO:
    # 🔍 Tìm camera trong MongoDB
    camera_data = camera_dba.find_one({"_id": ObjectId(camera_id)})
    if not camera_data:
        raise ValueError("Camera not found")

    # 🔍 Tìm danh sách người từ `person_ids`
    persons_data = list(person_dba.find_by_ids([ObjectId(pid) for pid in person_ids]))

    # Chuyển đổi dữ liệu camera và person thành `CameraSSDBO` và `PersonSSDBO`
    camera = CameraSS_Detection(camera_id=ObjectId(camera_data.id), ip_address=camera_data.ip_address, location=camera_data.location)
    persons = [PersonSSDBO(person_id=ObjectId(person.id), person_name=person.person_name) for person in persons_data]

    # 📌 Tạo object `DetectionDBO`
    detection = DetectionDBO(
        camera=camera,
        id_video=id_video,
        detection_time=detection_time,
        bounding_box=bounding_box,
        confidence=confidence,
        person=persons
    )

    return detection

def save_detection(detection: DetectionDBO) -> ObjectId:
    try:
        inserted_id = detection_dba.insert_one(detection)
        if inserted_id:
            return inserted_id
        else:
            Logger("save_detection").log_error("Failed to insert detection.")
            return None
    except Exception as e:
        Logger("save_detection").log_error(f"Exception: {e}")
        return None


if __name__ == "__main__":
    camera = create_camera(
        ip_address="192.168.1.100",
        connection_url="rtsp://192.168.1.100:554",
        location="Entrance",
        resolution="1080p",
        fps=30,
        status="active"
    )
    camera_id = save_camera(camera)
    print("Camera saved with ID:", camera_id)

    person = create_person(
        person_name="Bob Johnson",
        birth_date=datetime(1995, 6, 15),
        email="bob@example.com",
        phone_number="+123456789",
        face_feature=[0.23, 0.56, 0.12, 0.89]
    )
    person_id = save_person(person)
    print("Person saved with ID:", person_id)

    detection = create_detection(
        #  camera=camera,
        id_video=ObjectId("65f2b456abcde78901234567"),
        detection_time=datetime.utcnow(),
        bounding_box=(100, 150, 200, 250),
        confidence=0.95,
        # person=persons
        camera_id="67c2bff5fefdf1f1c983138e",
        person_ids=["67c320ef8b575a9eabd7c244", "67c321506f12fca832a5e1b5"]
    )
    detection_id = save_detection(detection)
    print("Detection saved with ID:", detection_id)

    video = create_video(
        start_time=datetime(2021, 10, 14, 15, 13, 20),
        end_time=datetime(2021, 10, 14, 15, 20, 30),
        url = "https://res.cloudinary.com/dqfjzvq7a/video/upload/v1634170000/2021-10-14_15-13-20.mp4",
        camera_id="67c2bff5fefdf1f1c983138e",
        detection_ids=["67c3cc257969f13fce916d6f", "67c3425cb22c89dfb3531ddb"],
    )

    video_id = save_video(video)
    print("Video saved with ID:", video_id)


