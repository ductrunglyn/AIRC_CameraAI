import os
import sys
from bson import ObjectId
from pydantic import BaseModel
from typing import Any, Dict, List
from datetime import datetime
from gridfs import GridFS

# Ensure correct project root directory setup
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from logger.logger import Logger
from database.dbo.video_chunk_dbo import VideoChunkDBO as VideoChunk
from database.dba.mongo_dba import MongoDBA
from configs import db_config
from utils.util import (
    normalize_id,
    validate_condition,
)

from pymongo.errors import PyMongoError


class VideoChunkDBA(MongoDBA):
    def __init__(self):
        super().__init__(db_config.SCHEMA["CHUNKS"])
        # self.fs = GridFS(self.collection.database)

    # Private methods for querying data
    def __find_one(self, condition: Dict[str, Any], session=None) -> VideoChunk:
        try:
            validated_condition = validate_condition(condition)
            result = self.collection.find_one(validated_condition, session=session)
            if not result:
                return None
            binary_file_id = result.get("binary_file_id")
            if binary_file_id:
                # Retrieve the video chunk data from GridFS
                result["chunk_data"] = self.fs.get(binary_file_id).read()
            return VideoChunk(**result)
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when find one: {err}")
            return None

    def __find_many(self, condition: Dict[str, Any], n: int = None, session=None) -> List[VideoChunk]:
        try:
            validated_condition = validate_condition(condition)
            cursor = self.collection.find(validated_condition, session=session).limit(n)
            return [VideoChunk.from_json_obj(data) for data in cursor]
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when find many: {err}")
            return []

    def __insert_one(self, obj: VideoChunk, session=None) -> ObjectId:
        try:
            data = obj.model_dump(exclude_defaults=True)
            if obj.chunk_data:
                # Store the video chunk data in GridFS and add the file_id to metadata
                file_id = self.fs.put(
                    obj.chunk_data, 
                    filename=f"video_chunk_{data.get('video_id')}", 
                    metadata={
                    "video_id": data.get("video_id"),
                    "chunk_number": data.get("chunk_number"),
                })
                data["binary_file_id"] = file_id
                # Remove chunk_data from the document to avoid storing it in the collection
                data.pop("chunk_data", None)
            
            result = self.collection.insert_one(data, session=session)
            return result.inserted_id
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when insert: {err}")
            return None

    def __insert_many(self, objs: List[VideoChunk], session=None) -> List[ObjectId]:
        try:
            data = [obj.model_dump(exclude_defaults=True) for obj in objs]
            result = self.collection.insert_many(data, session=session)
            return result.inserted_ids
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when insert many: {err}")
            return []
        
    
    def __delete_one(self, condition: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.delete_one(condition, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when delete one: {err}")
            return False

    def __delete_many(self, condition: Dict[str, Any], session=None) -> bool:
        try:
            result = self.collection.delete_many(condition, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when delete many: {err}")
            return False

    def __delete_by_id(self, id, session=None) -> bool:
        try:
            normalized_id = normalize_id(id)
            result = self.collection.delete_one({"_id": normalized_id}, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when delete by id: {err}")
            return False

    def __delete_by_ids(self, ids: List[Any], session=None) -> bool:
        try:
            bulk_deletes = self.prepare_bulk_deletes(ids)
            result = self.collection.bulk_write(bulk_deletes, session=session)
            return result.deleted_count > 0
        except ValueError as err:
            Logger("VideoChunkDBA").log_error(f"Error when delete many by id: {err}")
            return False



    # Public methods for transactions
    def find_one(self, condition: Dict[str, Any]) -> VideoChunk:
        return self.__find_one(condition)

    def find_many(self, condition: Dict[str, Any], n: int = None) -> List[VideoChunk]:
        return self.transaction(self.__find_many, condition=condition, n=n)

    def insert_one(self, obj: Any) -> ObjectId:
        return self.transaction(self.__insert_one, obj=obj)

    def insert_many(self, objs: Any) -> List[ObjectId]:
        return self.transaction(self.__insert_many, objs=objs)
    
    # Các phương thức public cho việc gọi và thực hiện giao dịch

    def find_by_id(self, id) -> VideoChunk:
        return self.transaction(self.__find_by_id, id=id)

    def find_by_ids(self, ids: List[Any]) -> List[VideoChunk]:
        return self.transaction(self.__find_by_ids, ids=ids)
    
    def insert_one(self, obj: Any) -> ObjectId:
        return self.transaction(self.__insert_one, obj=obj)

    def insert_many(self, objs: Any) -> List[ObjectId]:
        return self.transaction(self.__insert_many, objs=objs)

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


