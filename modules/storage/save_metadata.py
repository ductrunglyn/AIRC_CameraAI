from datetime import datetime, timedelta, timezone
import time
import os
import random
import sys
from typing import List, Optional
from bson import ObjectId

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from logger.logger import Logger

from database.dbo.camera_dbo import CameraDBO
from database.dbo.person_dbo import PersonDBO
from database.dbo.image_dbo import ImageDBO
from database.dbo.video_dbo import VideoDBO
# from database.dbo.frame_dbo import FrameDBO

from database.dbo.video_dbo import CameraSSDBO
from database.dbo.video_dbo import PersonSSDBO
# from database.dbo.frame_dbo import PersonSSDBO

from database.dba.camera_dba import CameraDBA
from database.dba.person_dba import PersonDBA
from database.dba.image_dba import ImageDBA
from database.dba.gridfs_dba import GridFSDBA
# from database.dba.frame_dba import FrameDBA
from database.dba.video_dba import VideoDBA


camera_dba = CameraDBA()
person_dba = PersonDBA()
image_dba = ImageDBA()
gridfs_dba = GridFSDBA()
# frame_dba = FrameDBA()
video_dba = VideoDBA()

# Camera
def create_camera(camera_id: str, ip_address: str, port: int, connection_url: str, location: str, resolution: str, fps: int, status: str, ) -> CameraDBO:
    return CameraDBO(
        _id = ObjectId(),
        camera_id=camera_id,
        ip_address=ip_address,
        port=port,
        connection_url=connection_url,
        location=location,
        resolution=resolution,
        fps=fps,
        status=status
    )

def insert_camera(camera: CameraDBO) -> ObjectId:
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
def create_person(person_id: str, full_name: str, birth_date: datetime, email: str, phone_number: str, address: str, position: str, lastest_img_version: int = 0) -> PersonDBO:
    return PersonDBO(
        person_id=person_id,
        full_name=full_name,
        birth_date=birth_date,
        email=email,
        phone_number=phone_number,
        address=address,
        position=position,
        lastest_img_version=lastest_img_version
    )

def insert_person(person: PersonDBO) -> ObjectId:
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

def update_person(person_id: str, lastest_img_version: int = None) -> bool:
    try:
        conditon = {"person_id": person_id}
        new_values = {"lastest_img_version": lastest_img_version, "updated_at": datetime.utcnow().replace(tzinfo=timezone.utc)}

        updated = person_dba.update_one(conditon, new_values)
        if updated:
            return True
        else:
            Logger("update_person").log_error("Failed to update person.")
            return False
    except Exception as e:
        Logger("update_person").log_error(f"Exception: {e}")
        return False

# Image
def create_image(person_id: str, file_ids: list[Optional[ObjectId]], image_version: int) -> ImageDBO:
    return ImageDBO(
        person_id=person_id,
        file_ids=file_ids,
        image_version=image_version
    )

def save_image(image: ImageDBO) -> ObjectId:
    try:
        inserted_id = image_dba.insert_one(image)
        if inserted_id:
            return inserted_id
        else:
            Logger("save_image").log_error("Failed to insert image.")
            return None
    except Exception as e:
        Logger("save_image").log_error(f"Exception: {e}")
        return None
    
def gridfs_save_image(paths: list[str]):
    try:
        inserted_id = gridfs_dba.upload_many(paths)
        if inserted_id:
            return inserted_id
        else:
            Logger("gridfs_save_image").log_error("Failed to insert image.")
            return None
    except Exception as e:
        Logger("gridfs_save_image").log_error(f"Exception: {e}")
        return None

def get_next_image_version(person_id: str) -> int:
    try:
        latest_image = image_dba.find_many(
            {"person_id": person_id},
            sort=[("image_version", -1)],  # Truyền sort vào đây
            n=1
        )

        if latest_image:
            return latest_image[0].image_version + 1  # Lấy version mới nhất +1
        else:
            return 1  # Nếu không có bản ghi nào, bắt đầu từ version 1
    except Exception as e:
        Logger("get_next_image_version").log_error(f"Exception: {e}")
        return 1

# Video
def create_video(start_time: datetime, end_time: datetime, camera_id: str) -> VideoDBO:
    camera_data = camera_dba.find_one({"camera_id": camera_id})
    if not camera_data:
        raise ValueError("Camera not found")
    
    camera = CameraSSDBO(camera_id=camera_data.camera_id, location=camera_data.location, updated_at=camera_data.updated_at)
  
    return VideoDBO(
        camera=camera,
        start_time=start_time,
        end_time=end_time,
        video_url="",
        person_list=[],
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

def update_video(video_id: ObjectId, end_time, video_url: str, person_list: dict[str, list], action_list) -> bool:
    if person_list:
        person_ids = list(person_list.keys())
        persons_data = person_dba.find_many({"person_id": {"$in": [pid for pid in person_ids]}}, n=len(person_ids))
        if not persons_data:
            raise ValueError("No persons found for the given IDs")
        
        persons = []
        for person_data in persons_data:
            # Convert datetime objects to strings in the timestamps list
            timestamps_list = person_list.get(person_data.person_id, [])
            # formatted_timestamps = [ts.isoformat() for ts in timestamps_list]
            
            # Create a dictionary instead of PersonSSDBO object
            person_dict = {
                "person_id": person_data.person_id,
                "full_name": person_data.full_name,
                "position": person_data.position,
                "lastest_image_version": person_data.lastest_img_version,
                "updated_at": person_data.updated_at.isoformat() if hasattr(person_data.updated_at, 'isoformat') else person_data.updated_at,
                "behavior": action_list,
                "timestamps": [ts.isoformat() for ts in timestamps_list]
            }
            persons.append(person_dict)
        
    else:
        persons = []
    
    id = video_id
    new_value = {
        "end_time": end_time,
        "video_url": video_url,
        "person_list": persons
    }
    updated = video_dba.update_by_id(id, new_value)
    if updated:
        return True
    else:
        Logger("update_video").log_error("Failed to update video.")
        return False

def update_person_timestamps(video_id: ObjectId, person_id: str, timestamp: datetime) -> bool:
    try:
        # Find the video
        video = video_dba.find_one({"_id": video_id})
        if not video:
            raise ValueError("Video not found")
        
        # Find the person in the person_list
        person_list = video.get("person_list", [])
        person_found = False
        
        for person in person_list:
            if person["person_id"] == person_id:
                # Initialize timestamps list if it doesn't exist
                if "timestamps" not in person:
                    person["timestamps"] = []
                # Add the new timestamp
                person["timestamps"].append(timestamp)
                person_found = True
                break
        
        if not person_found:
            # If person not found, create new person entry
            person_data = person_dba.find_one({"person_id": person_id})
            if not person_data:
                raise ValueError("Person not found")
            
            new_person = {
                "person_id": person_id,
                "position": person_data.get("position", ""),
                "lastest_image_version": person_data.get("lastest_img_version", 0),
                "updated_at": person_data.get("updated_at", datetime.utcnow().replace(tzinfo=timezone.utc)),
                "timestamps": [timestamp]
            }
            person_list.append(new_person)
        
        # Update the video with the modified person_list
        new_value = {"person_list": person_list}
        updated = video_dba.update_by_id(video_id, new_value)
        
        if updated:
            return True
        else:
            Logger("update_person_timestamps").log_error("Failed to update person timestamps.")
            return False
    except Exception as e:
        Logger("update_person_timestamps").log_error(f"Exception: {e}")
        return False

#--------------Main---------------#
if __name__ == "__main__":
    # camera = create_camera(
    #     camera_id="CAM_1",
    #     ip_address="192.168.1.100",
    #     port=554,
    #     connection_url="rtsp://192.168.1.100:554",
    #     location="Entrance",
    #     resolution="1080p",
    #     fps=30,
    #     status="active"
    # )
    # camera_id = insert_camera(camera)
    # print("Camera saved with ID:", camera_id)

    #--------------------------------------------------#

    person = create_person(
        person_id="PER_5",
        full_name="Unknown",
        birth_date=datetime(1995, 6, 15),
        email="Unknown",
        phone_number="Unknown",
        address="Unknown",
        position="Unknown",
    )
    person_id = insert_person(person)
    print("Person saved with ID:", person_id)

    #--------------------------------------------------#
    # person_id = "PER_1"

    # image_ids = gridfs_save_image([r"C:\Users\admin\Pictures\eaut_logo.png", r"C:\Users\admin\Pictures\book.png"])
    # print("Image saved with ID:", image_ids)

    # image_version = get_next_image_version(person_id)

    # image = create_image(
    #     person_id=person_id,
    #     file_ids=image_ids,
    #     image_version=image_version
    # )
    # image_id = save_image(image)
    # print("Image saved with ID:", image_id)

    # update_person(person_id, image_version)
    

    #--------------------------------------------------#
    # def frames_generator_mock(fps=1, duration=10):
    #     total_frames = fps * duration
    #     for frame_number in range(1, total_frames + 1):
    #         yield {
    #             "frame_number": frame_number,
    #             "timestamp": datetime.utcnow().replace(tzinfo=timezone.utc),
    #             "person_ids": [f"PER_{random.randint(1, 5)}"] if random.random() < 0.9 else []
    #         }


    # video = create_video(
    #     start_time=datetime.utcnow().replace(tzinfo=timezone.utc),
    #     end_time=datetime.utcnow().replace(tzinfo=timezone.utc),
    #     camera_id="CAM_1"
    # )
    # video_id = save_video(video)
    # print("Video saved with ID:", video_id)

    # frame = create_frame(
    #     video_id=ObjectId('67e4bd434ca0908ffc851822'),
    #     frame_number=1,
    #     timestamp=datetime.utcnow().replace(tzinfo=timezone.utc),
    #     person_ids=["PER_1"]
    # )
    # frame_id = save_frame(frame)
    # print("Video saved with ID:", frame_id)

    # frame_list = []
    # start_time = datetime.utcnow().replace(tzinfo=timezone.utc)

    # frames_generator = frames_generator_mock()

    # for frame_info in frames_generator:
    #     timestamp = datetime.utcnow().replace(tzinfo=timezone.utc)
    #     frame = create_frame(video_id, frame_info["frame_number"],timestamp, frame_info["person_ids"])
    #     save_frame(frame)

    #     # print("person_ids:", frame_info["person_ids"])
    #     if frame_info["person_ids"]:
    #         frame_list.append(frame_info["frame_number"])

    #     # if time.time() - start_time.timestamp() >= 10:
    #     if len(frame_list) == 5:
    #         update_frame_number_list(video_id, frame_list)
    #         frame_list = []
    #         start_time = time.time()

    # update_end_time(video_id)
    # update_video_url(video_id, video_url="cloudinary")

    






    #--------------------------------------------------#
