import os
import sys
from bson import ObjectId
from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from datetime import datetime

# Ensure the current directory and project root are correctly set
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from logger.logger import Logger
from ssc.database.dbo.detection_dbo import DetectionsDBO as Detections
from database.dba.mongo_dba import MongoDBA
from configs import db_config
from utils.util import (
    normalize_id,
    validate_condition,
)
from pymongo.errors import PyMongoError

class DetectionsDBA(MongoDBA):
    def __init__(self):
        super().__init__(db_config.SCHEMA["DETECTIONS"])

    def __find_one(self, condition: Dict[str, Any], session=None) -> Optional[Detections]:
        try:
            validated_condition = validate_condition(condition)
            result = self.collection.find_one(validated_condition, session=session)
            if result:
                return Detections(**result)
            return None
        except ValueError as err:
            Logger("DetectionsDBA").log_error(f"Error when finding one: {err}")
            return None

    def __find_many(self, condition: Dict[str, Any], n: int = None, session=None) -> List[Detections]:
        try:
            validated_condition = validate_condition(condition)
            cursor = self.collection.find(validated_condition, session=session).limit(n)
            return [Detections(**data) for data in cursor]
        except ValueError as err:
            Logger("DetectionsDBA").log_error(f"Error when finding many: {err}")
            return []

    def __insert_one(self, obj: Detections, session=None) -> ObjectId:
        try:
            data = obj.model_dump(exclude_defaults=True)
            result = self.collection.insert_one(data, session=session)
            return result.inserted_id
        except ValueError as err:
            Logger("DetectionsDBA").log_error(f"Error when inserting: {err}")
            return None

    def __update_one(self, condition: Dict[str, Any], new_value: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.update_one(condition, {"$set": new_value}, session=session)
            return result.modified_count > 0
        except ValueError as err:
            Logger("DetectionsDBA").log_error(f"Error when updating one: {err}")
            return False

    def __delete_one(self, condition: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.delete_one(condition, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("DetectionsDBA").log_error(f"Error when deleting one: {err}")
            return False

    def find_one(self, condition: Dict[str, Any]) -> Optional[Detections]:
        return self.transaction(self.__find_one, condition=condition)

    def find_many(self, condition: Dict[str, Any], n: int = None) -> List[Detections]:
        return self.__find_many(condition=condition, n=n)

    def insert_one(self, obj: Detections) -> ObjectId:
        return self.__insert_one(obj)

    def update_one(self, condition: Dict[str, Any], new_value: Dict[str, Any]) -> bool:
        return self.transaction(self.__update_one, condition=condition, new_value=new_value)

    def delete_one(self, condition: Dict[str, Any]) -> bool:
        return self.transaction(self.__delete_one, condition=condition)
