import gridfs
from bson import ObjectId
from typing import List, Any
from pymongo.errors import PyMongoError

from database.dba.mongo_dba import MongoDBA
from configs import db_config
from logger.logger import Logger

class GridFSDBA(MongoDBA):
    def __init__(self):
        super().__init__(collection_name="gridfs")
        self.fs = gridfs.GridFS(self.connection.database)

    def __upload_one(self, file_path: str, session=None) -> ObjectId:
        """Tải một file lên GridFS và trả về ObjectId."""
        try:
            with open(file_path, "rb") as f:
                file_id = self.fs.put(f, filename=file_path.split("/")[-1], session=session)
                return file_id
        except (IOError, PyMongoError) as err:
            Logger("GridFSDBA").log_error(f"Error when uploading file {file_path}: {err}")
            return None

    def __upload_many(self, file_paths: List[str], session=None) -> List[ObjectId]:
        """Tải nhiều file lên GridFS và trả về danh sách ObjectId."""
        object_ids = []
        for file_path in file_paths:
            file_id = self.__upload_one(file_path, session)
            if file_id:
                object_ids.append(file_id)
        return object_ids

    def upload_one(self, file_path: str) -> ObjectId:
        """Public method để tải một file lên GridFS."""
        return self.__upload_one(file_path)

    def upload_many(self, file_paths: List[str]) -> List[ObjectId]:
        """Public method để tải nhiều file lên GridFS."""
        return self.__upload_many(file_paths)
    
     # Stub methods để tránh lỗi khi khởi tạo class
    def find_by_id(self, file_id: ObjectId):
        raise NotImplementedError("find_by_id không được hỗ trợ trong GridFSDBA")

    def find_by_ids(self, file_ids: list[ObjectId]):
        raise NotImplementedError("find_by_ids không được hỗ trợ trong GridFSDBA")

    def delete_by_id(self, file_id: ObjectId) -> bool:
        raise NotImplementedError("delete_by_id không được hỗ trợ trong GridFSDBA")

    def delete_by_ids(self, file_ids: list[ObjectId]) -> bool:
        raise NotImplementedError("delete_by_ids không được hỗ trợ trong GridFSDBA")

    def update_by_id(self, file_id: ObjectId, new_file_path: str) -> bool:
        raise NotImplementedError("update_by_id không được hỗ trợ trong GridFSDBA")

    def update_by_ids(self, file_ids: list[ObjectId], new_file_paths: list[str]) -> bool:
        raise NotImplementedError("update_by_ids không được hỗ trợ trong GridFSDBA")
