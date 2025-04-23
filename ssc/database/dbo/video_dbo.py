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

class CameraSSDBO(BaseDBO):
    camera_id: str
    location: str
    updated_at: datetime

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass

class BehaviorSSDBO(BaseDBO):
    behavior_id: str
    description: str
    severity: str

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass

class PersonSSDBO(BaseDBO):
    person_id: str
    full_name: str
    position: str
    lastest_image_version: int
    updated_at: datetime
    behavior: Optional[BehaviorSSDBO]
    timestamps: Optional[List[datetime]]

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass
    
class VideoDBO(BaseDBO):
    camera: CameraSSDBO
    start_time: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc))
    end_time: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc))
    video_url: Optional[str] = None
    person_list: List[PersonSSDBO]

    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass