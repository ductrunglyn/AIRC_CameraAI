import os
import sys
from bson import ObjectId
from pydantic import BaseModel
from typing import Any, Dict, List
from datetime import datetime

# Đảm bảo thư mục hiện tại và thư mục gốc của dự án được thiết lập đúng
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from logger.logger import Logger
from ssc.database.dbo.video_metadata_dbo import VideoDBO as Video
from database.dba.mongo_dba import MongoDBA
from configs import db_config
from utils.util import (
    normalize_id,
    validate_condition,
)

from pymongo.errors import PyMongoError


class VideoDBA(MongoDBA):
    def __init__(self):
        super().__init__(db_config.SCHEMA["VIDEOS"])

    # 📌 Tìm một video theo điều kiện
    def __find_one(self, condition: Dict[str, Any], session=None) -> Video:
        try:
            validated_condition = validate_condition(condition)
            result = self.collection.find_one(validated_condition, session=session)
            if result:
                return Video(**result)
            return None
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when finding one: {err}")
            return None

    # 📌 Tìm nhiều video theo điều kiện
    def __find_many(self, condition: Dict[str, Any], n: int = None, session=None) -> List[Video]:
        try:
            validated_condition = validate_condition(condition)
            cursor = self.collection.find(validated_condition, session=session).limit(n)
            return [Video(**data) for data in cursor]
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when finding many: {err}")
            return []

    # 📌 Tìm video theo ID
    def __find_by_id(self, id, session=None) -> Video:
        try:
            normalized_id = normalize_id(id)
            result = self.collection.find_one({"_id": normalized_id}, session=session)
            if result:
                return Video(**result)
            return None
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when finding by ID: {err}")
            return None

    # 📌 Tìm nhiều video theo danh sách ID
    def __find_by_ids(self, ids: List[Any], session=None) -> List[Video]:
        try:
            normalized_ids = [normalize_id(id) for id in ids]
            results = self.collection.find({"_id": {"$in": normalized_ids}}, session=session)
            return [Video(**result) for result in results]
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when finding by IDs: {err}")
            return []

    # 📌 Thêm một video mới
    def __insert_one(self, obj: Video, session=None) -> ObjectId:
        try:
            data = obj.model_dump(exclude_defaults=True)
            result = self.collection.insert_one(data, session=session)
            return result.inserted_id
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when inserting: {err}")
            return None

    # 📌 Thêm nhiều video
    def __insert_many(self, objs: List[Video], session=None) -> List[ObjectId]:
        try:
            data = [obj.model_dump(exclude_defaults=True) for obj in objs]
            result = self.collection.insert_many(data, session=session)
            return result.inserted_ids
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when inserting many: {err}")
            return []

    # 📌 Cập nhật một video theo điều kiện
    def __update_one(self, condition: Dict[str, Any], new_value: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.update_one(condition, {"$set": new_value}, session=session)
            return result.modified_count > 0
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when updating one: {err}")
            return False

    # 📌 Cập nhật nhiều video theo điều kiện
    def __update_many(self, condition: Dict[str, Any], new_values: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.update_many(condition, {"$set": new_values}, session=session)
            return result.modified_count > 0
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when updating many: {err}")
            return False

    # 📌 Cập nhật video theo ID
    def __update_by_id(self, id, new_value: Dict[str, Any], session=None) -> bool:
        try:
            normalized_id = normalize_id(id)
            result = self.collection.update_one({"_id": normalized_id}, {"$set": new_value}, session=session)
            return result.modified_count > 0
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when updating by ID: {err}")
            return False

    # 📌 Xóa một video theo điều kiện
    def __delete_one(self, condition: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.delete_one(condition, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when deleting one: {err}")
            return False

    # 📌 Xóa nhiều video theo điều kiện
    def __delete_many(self, condition: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.delete_many(condition, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when deleting many: {err}")
            return False

    # 📌 Xóa video theo ID
    def __delete_by_id(self, id, session=None) -> bool:
        try:
            normalized_id = normalize_id(id)
            result = self.collection.delete_one({"_id": normalized_id}, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("VideoDBA").log_error(f"Error when deleting by ID: {err}")
            return False

    # 📌 Public APIs để gọi DBA từ bên ngoài
    def find_one(self, condition: Dict[str, Any]) -> Video:
        return self.transaction(self.__find_one, condition=condition)

    def find_many(self, condition: Dict[str, Any], n: int = None) -> List[Video]:
        return self.__find_many(condition=condition, n=n)

    def find_by_id(self, id) -> Video:
        return self.transaction(self.__find_by_id, id=id)

    def find_by_ids(self, ids: List[Any]) -> List[Video]:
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

    def delete_one(self, condition: Dict[str, Any]) -> bool:
        return self.transaction(self.__delete_one, condition=condition)

    def delete_many(self, condition: Dict[str, Any]) -> bool:
        return self.transaction(self.__delete_many, condition=condition)

    def delete_by_id(self, id) -> bool:
        return self.transaction(self.__delete_by_id, id=id)
