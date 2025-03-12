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

class PersonSSDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    person_id: Optional[ObjectId]
    person_name: str

    @field_validator("person_id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass

class DetectionDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    id_video : Optional[ObjectId]
    camera: CameraSSDBO
    id_video: ObjectId
    detection_time: datetime = Field(default_factory=datetime.utcnow)
    bounding_box: tuple[int, int, int, int]
    confidence: float
    person: List[PersonSSDBO]

    @field_validator("id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass