import os
import sys
from bson import ObjectId
from pydantic import ConfigDict, Field, field_validator
from typing import List, Optional
from datetime import datetime, timezone

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from patterns.base_dbo import BaseDBO

class LocationInVideoDBO(BaseDBO):
    location_id: Optional[ObjectId]
    location_code: Optional[str]
    location_name: Optional[str]
    location_last_update_at: Optional[datetime]

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass

class CameraInVideoDBO(BaseDBO):
    camera_id: Optional[ObjectId]
    camera_code: Optional[str]
    camera_name: Optional[str]
    camera_last_update_at: Optional[datetime]
    location: LocationInVideoDBO

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass
    
class VideoDBO(BaseDBO):
    video_code: Optional[str]
    video_url: Optional[str] = None
    people_ids: List[ObjectId] = []
    start_time: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc))
    end_time: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc))
    created_at: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc))
    camera: CameraInVideoDBO

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass