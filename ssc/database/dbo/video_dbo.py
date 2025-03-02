import os
import sys
from bson import ObjectId
from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import List, Optional
from datetime import datetime

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from patterns.base_dbo import BaseDBO

class CameraSSDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    camera_id: Optional[ObjectId]
    ip_address: str
    location: str
    
    @field_validator("camera_id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass

class DetectionsSSDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    detection_id: Optional[ObjectId]
    detection_time: datetime
    
    @field_validator("detection_id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass
    
class VideoDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    camera: CameraSSDBO
    start_time: datetime
    end_time: datetime
    url: str
    detections: List[DetectionsSSDBO]

    @field_validator("id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass