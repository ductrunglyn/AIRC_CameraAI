# controllers/frame_controller.py
import os
import sys
from typing import List, Tuple

current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../"))
sys.path.append(project_root)

from database.dba.frame_dba import FrameDBA
from database.dbo.frame_dbo import FrameDBO
from utils.util import normalize_id
from typing import List, Tuple

class FrameController:
    current_frames = []

    def __init__(self):
        self.dba = FrameDBA()

    async def get_frames(self, n: int) -> Tuple[bool, List[dict]]:
        try:
            # Lấy danh sách các frame từ cơ sở dữ liệu
            result = self.dba.find_many({}, n)
            FrameController.current_frames = result  # Lưu vào bộ nhớ
            # Chuyển các frame thành JSON để trả về
            json_frames = [frame.to_json() for frame in result]
            successed = True
            return successed, json_frames
        except Exception as e:
            successed = False
            print("Exception in get_frames:", e)
            return successed, None

    async def insert_frames(self, frames: List[dict]) -> bool:
        try:
            # Chuyển đổi các dict thành các đối tượng FrameDBO
            frames = [FrameDBO(**frame) for frame in frames]
            # Chèn vào cơ sở dữ liệu
            self.dba.insert_many(frames)
            successed = True
            return successed
        except Exception as e:
            print("Exception in insert_frames in controllers:", e)
            successed = False
            return successed

    async def update_frames(self, in_frames: List[dict]) -> bool:
        try:
            # Chuyển các dict thành đối tượng FrameDBO
            in_frames = [FrameDBO.from_json_obj(frame) for frame in in_frames]
            current_frames = FrameController.current_frames  # Lấy các frame hiện tại từ bộ nhớ
            print("current_frames: ", current_frames)
            # Tạo dictionary với id là khóa để dễ dàng tìm kiếm
            current_frames_dict = {str(q.frame_id): q for q in current_frames}
            frames_to_update = []

            for incoming_frame in in_frames:
                # Tìm frame hiện tại tương ứng với frame incoming
                current_frame = current_frames_dict.get(str(incoming_frame.frame_id))
                print("in: ", incoming_frame)
                print("cur:", current_frame)
                if current_frame and incoming_frame != current_frame:
                    frames_to_update.append(incoming_frame)

            if frames_to_update:
                # Cập nhật các frame thay đổi
                self.dba.update_many(
                    {"_id": {"$in": [frame.frame_id for frame in frames_to_update]}},  # Điều kiện tìm frame
                    {"$set": {frame.frame_id: frame.model_dump() for frame in frames_to_update}}  # Cập nhật thông tin
                )
            successed = True
            return successed
        except Exception as e:
            print("Exception in update_frames:", e)
            successed = False
            return successed

    async def delete_frames(self, ids: List[str]) -> bool:
        try:
            # Chuyển đổi ID sang ObjectId hợp lệ
            ids = [normalize_id(id) for id in ids]
            # Thực hiện xóa các frame với các ID này
            self.dba.delete_by_ids(ids)
            successed = True
            return successed
        except Exception as e:
            print("Exception in delete_frames:", e)
            successed = False
            return successed
