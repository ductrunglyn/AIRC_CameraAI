import os
import sys
from bson import ObjectId
from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import List, Optional
from datetime import datetime, timezone

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from patterns.base_dbo import BaseDBO

class VideoChunkDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    video_id: str  # Reference to the parent video
    chunk_number: int  # Sequential number of the 
    chunk_data: Optional[bytes] = Field(default=None)  # Binary data of the video chunk
    start_time: datetime  # Start time of the chunk
    end_time: datetime  # End time of the chunk
    frame_rate: float  # Frame rate of the chunk
    binary_file_id: Optional[ObjectId] = Field(default=None)  # GridFS file ID for the binary chunk data

    @field_validator("id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value

    @field_validator("start_time", "end_time", mode="before")
    def ensure_utc(cls, value):
        if value and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value

    model_config = ConfigDict(
        arbitrary_types_allowed=True,
        json_encoders={ObjectId: str, datetime: str},
    )
    
    def validate(self):
        # Implement validation logic if required
        pass
