import os
import sys
from bson import ObjectId
from pydantic import ConfigDict, Field, field_validator
from typing import List, Optional
from datetime import datetime, timezone
from database.dbo.face_dbo import FaceDBO
from database.dbo.person_dbo import PersonDBO

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from patterns.base_dbo import BaseDBO

class FrameDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    # frame_img: dict  
    chunk_number: int   # The chunk to which this frame belongs
    frame_number: int   # Frame number within the entire video
    timestamp: datetime # Frame timestamp
    persons: List[PersonDBO] # List of persons detected in the frame
    faces: List[FaceDBO]     # List of faces detected in the frame

    @field_validator("id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value

    @field_validator("timestamp", mode="before")
    def ensure_utc(cls, value):
        if value and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value
    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str, datetime: str})

    def validate(self):
        # Implement validation logic if required
        pass
