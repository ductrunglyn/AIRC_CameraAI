import os
import sys
from bson import ObjectId
from typing import Any, Dict, List

# Đảm bảo thư mục hiện tại và thư mục gốc của dự án được thiết lập đúng
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from logger.logger import Logger
from database.dbo.camera_dbo import CameraDBO as Camera
from database.dba.mongo_dba import MongoDBA
from configs import db_config
from ssc.utils.util import normalize_id, validate_condition

class CameraDBA(MongoDBA):
    def __init__(self):
        super().__init__(db_config.SCHEMA["CAMERAS"])

    # ==========================
    # Private Methods (Internal Queries)
    # ==========================
    def __find_one(self, condition: Dict[str, Any], session=None) -> Camera:
        try:
            result = self.collection.find_one(validate_condition(condition), session=session)
            return Camera(**result) if result else None
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when finding one: {err}")
            return None

    def __find_many(self, condition: Dict[str, Any], n: int = None, session=None) -> List[Camera]:
        try:
            cursor = self.collection.find(validate_condition(condition), session=session).limit(n)
            return [Camera(**data) for data in cursor]
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when finding many: {err}")
            return []

    def __find_by_id(self, id, session=None) -> Camera:
        try:
            result = self.collection.find_one({"_id": normalize_id(id)}, session=session)
            return Camera(**result) if result else None
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when finding by id: {err}")
            return None
        
    def __find_by_ids(self, ids: List[Any], session=None) -> List[Camera]:
        try:
            cursor = self.collection.find({"_id": {"$in": [normalize_id(i) for i in ids]}}, session=session)
            return [Camera(**data) for data in cursor]
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when finding by ids: {err}")
            return []

    def __insert_one(self, obj: Camera, session=None) -> ObjectId:
        try:
            data = obj.model_dump()
            return self.collection.insert_one(data, session=session).inserted_id
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when inserting: {err}")
            return None

    def __insert_many(self, objs: List[Camera], session=None) -> List[ObjectId]:
        try:
            data = [obj.model_dump() for obj in objs]
            return self.collection.insert_many(data, session=session).inserted_ids
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when inserting many: {err}")
            return []

    def __update_one(self, condition: Dict[str, Any], new_value: Dict[str, Any], session=None) -> bool:
        try:
            return self.collection.update_one(condition, {"$set": new_value}, session=session).modified_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when updating one: {err}")
            return False

    def __update_many(self, condition: Dict[str, Any], new_values: Dict[str, Any], session=None) -> bool:
        try:
            return self.collection.update_many(condition, {"$set": new_values}, session=session).modified_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when updating many: {err}")
            return False
    
    def __update_by_id(self, id, new_value: List[Any], session=None) -> bool:
        try:
            normalized_id = normalize_id(id)
            result = self.collection.update_one(
                {"_id": normalized_id}, {"$set": new_value}, session=session
            )
            return result.modified_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when update by id: {err}")
            return False

    def __update_by_ids(self, ids: List[Any], new_values: List[Dict[str, Any]], session=None) -> bool:
        try:
            bulk_updates = MongoDBA.prepare_bulk_updates(ids, new_values)
            result = self.collection.bulk_write(bulk_updates, session=session)
            return result.modified_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when update many by id: {err}")
            return False

    def __delete_one(self, condition: Dict[str, Any], session=None) -> bool:
        try:
            return self.collection.delete_one(condition, session=session).deleted_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when deleting one: {err}")
            return False

    def __delete_many(self, condition: Dict[str, Any], session=None) -> bool:
        try:
            return self.collection.delete_many(condition, session=session).deleted_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when deleting many: {err}")
            return False
        
    def __delete_by_id(self, id, session=None) -> bool:
        try:
            normalized_id = normalize_id(id)
            result = self.collection.delete_one({"_id": normalized_id}, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when delete by id: {err}")
            return False

    def __delete_by_ids(self, ids: List[Any], session=None) -> bool:
        try:
            bulk_deletes = self.prepare_bulk_deletes(ids)
            result = self.collection.bulk_write(bulk_deletes, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("CameraDBA").log_error(f"Error when delete many by id: {err}")
            return False

    # ==========================
    # Public Methods
    # ==========================
    def find_one(self, condition: Dict[str, Any]) -> Camera:
        return self.transaction(self.__find_one, condition=condition)

    def find_many(self, condition: Dict[str, Any], n: int = None) -> List[Camera]:
        return self.__find_many(condition=condition, n=n)

    def find_by_id(self, id) -> Camera:
        return self.transaction(self.__find_by_id, id=id)
    
    def find_by_ids(self, ids: List[Any]) -> List[Camera]:
        return self.transaction(self.__find_by_ids, ids=ids)

    def insert_one(self, obj: Any) -> ObjectId:
        return self.__insert_one(obj)

    def insert_many(self, objs: Any) -> List[ObjectId]:
        return self.__insert_many(objs)

    def update_one(self, condition: Dict[str, Any], new_value: Dict[str, Any]) -> bool:
        return self.transaction(self.__update_one, condition=condition, new_value=new_value)

    def update_many(self, condition: Dict[str, Any], new_values: Dict[str, Any]) -> bool:
        return self.transaction(self.__update_many, condition=condition, new_values=new_values)
    
    def update_by_id(self, id, new_value: Dict[str, Any]) -> bool:
        return self.transaction(self.__update_by_id, id=id, new_value=new_value)

    def update_by_ids(self, ids: List[Any], new_values: List[Dict[str, Any]]) -> bool:
        return self.transaction(self.__update_by_ids, ids=ids, new_values=new_values)

    def delete_one(self, condition: Dict[str, Any]) -> bool:
        return self.transaction(self.__delete_one, condition=condition)

    def delete_many(self, condition: Dict[str, Any]) -> bool:
        return self.transaction(self.__delete_many, condition=condition)
    
    def delete_by_id(self, id) -> bool:
        return self.transaction(self.__delete_by_id, id=id)

    def delete_by_ids(self, ids: List[Any]) -> bool:
        return self.transaction(self.__delete_by_ids, ids=ids)
