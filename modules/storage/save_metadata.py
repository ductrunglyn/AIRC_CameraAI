from datetime import datetime, timedelta, timezone
import time
import os
import random
import sys
from typing import List, Optional
import uuid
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

from database.dbo.video_dbo import CameraInVideoDBO
from database.dbo.video_dbo import LocationInVideoDBO
# from database.dbo.frame_dbo import PersonSSDBO

from database.dba.camera_dba import CameraDBA
from database.dba.person_dba import PersonDBA
from database.dba.image_dba import ImageDBA
from database.dba.gridfs_dba import GridFSDBA
# from database.dba.frame_dba import FrameDBA
from database.dba.video_dba import VideoDBA
from database.dba.location_dba import LocationDBA

camera_dba = CameraDBA()
person_dba = PersonDBA()
image_dba = ImageDBA()
gridfs_dba = GridFSDBA()
# frame_dba = FrameDBA()
video_dba = VideoDBA()
location_dba = LocationDBA()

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
def generate_video_code():
    return f"VID-{uuid.uuid4().hex[:8].upper()}"

def create_video(start_time: datetime, end_time: datetime, camera_id: str) -> VideoDBO:
    camera_data = camera_dba.find_one({"_id": ObjectId(camera_id)})
    if not camera_data:
        raise ValueError("Camera not found")
    
    location_data = location_dba.find_one({"_id": ObjectId(camera_data.location_id)})
    if not location_data:
        raise ValueError("Location not found")

    
    location = LocationInVideoDBO(
        location_id=ObjectId(camera_data.location_id),
        location_code=location_data.location_code,
        location_name=location_data.location_name,
        location_last_update_at=location_data.updated_at
    )

    camera = CameraInVideoDBO(
        camera_id=ObjectId(camera_id),
        camera_code=camera_data.camera_code,
        camera_name=camera_data.camera_name,
        camera_last_update_at=camera_data.updated_at,
        location=location
    )

    video = VideoDBO(
        video_code=generate_video_code(),
        video_url=None,
        people_ids=[],
        start_time=start_time,
        end_time=end_time,
        created_at=datetime.utcnow().replace(tzinfo=timezone.utc),
        updated_at=datetime.utcnow().replace(tzinfo=timezone.utc),
        camera=camera
    )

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

def update_video(video_id: ObjectId, end_time, video_url: str, person_ids: list[str]) -> bool:
    if person_ids:
        
        # person_data = person_dba.find_one({"person_code": "PER001"})
        # print("person_data:", person_data)

        persons_data = person_dba.find_many({"person_code": {"$in": [pid for pid in person_ids]}}, n=len(person_ids))
        if not persons_data:
            raise ValueError("No persons found for the given IDs")
        
        person_ids = []
        for person_data in persons_data:
            # Convert datetime objects to strings in the timestamps list
            # timestamps_list = person_list.get(person_data.person_code, [])
            # formatted_timestamps = [ts.isoformat() for ts in timestamps_list]
            
            # Create a dictionary instead of PersonSSDBO object
            # person_dict = {
            #     "person_code": person_data.person_code,
            #     "full_name": person_data.full_name,
            #     "gender": person_data.gender,
            #     "position_id": person_data.position_id,
            #     "phone_number": person_data.phone_number,
            #     "email": person_data.email,
            #     "address": person_data.address,
            #     "latest_img_version": person_data.latest_img_version,
            #     "updated_at": person_data.updated_at
            # }

            person_id = person_data.id
            person_ids.append(person_id)
        
    else:
        person_ids = []
    
    id = video_id
    new_value = {
        "end_time": end_time,
        "video_url": video_url,
        "people_ids": person_ids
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


    #--------------------------------------------------#

    video_id = create_video(
        start_time=datetime.utcnow().replace(tzinfo=timezone.utc),
        end_time=datetime.utcnow().replace(tzinfo=timezone.utc),
        camera_id="683e767d07439f5864c1159d"
    )
    print("Video saved with ID:", video_id)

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
