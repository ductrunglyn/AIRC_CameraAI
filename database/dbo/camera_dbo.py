import os
import sys
from bson import ObjectId
from pydantic import ConfigDict, Field, field_validator
from typing import Optional
from datetime import datetime, timezone

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from patterns.base_dbo import BaseDBO

class CameraDBO(BaseDBO):
    camera_code: str
    camera_name: str
    ip_address: str
    port: int
    connection_string: str
    resolution: str
    fps: int
    location_id: ObjectId
    status: str
    created_at: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc), frozen=True)
    updated_at: datetime = Field(default_factory=lambda: datetime.utcnow().replace(tzinfo=timezone.utc))
    
    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass