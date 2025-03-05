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

class CameraDBO(BaseDBO):
    id: Optional[ObjectId] = Field(default=None, alias="_id")
    ip_address: str
    connection_url: str
    location: str
    resolution: str
    fps: int
    status: str
    created_at: datetime = Field(default_factory=datetime.utcnow, frozen=True)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    @field_validator("id", mode="before")
    def convert_to_object_id(cls, value):
        if isinstance(value, str):
            return ObjectId(value)
        return value
    
    model_config = ConfigDict(arbitrary_types_allowed=True, json_encoders={ObjectId: str})

    def validate(self):
        # Implement validation logic if required
        pass