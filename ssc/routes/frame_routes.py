# routes/frame_routes.py
from fastapi import APIRouter, Query, HTTPException
from typing import List
import os
import sys
import asyncio

current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../"))
sys.path.append(project_root)

from controllers.frame_controller import FrameController
from utils.util import validate_input, validate_positive_number

router = APIRouter()


@router.get("/frames")
async def get_frames(N: int = Query(description="Number of frames to retrieve")):
    try:
        if not validate_positive_number(N):
            return {"status": False, "message": "Input must be a positive number"}
        
        frame_controller = FrameController()
        successed, frames = await frame_controller.get_frames(N)
        
        if successed:
            return {"status": True, "data": frames}
        else:
            return {"status": False, "error_code": 202, "error_message": "Failed to fetch frames from the database."}
    except Exception as err:
        return {"status": False, "error_code": 404, "error_message": str(err)}

@router.post("/frames")
async def insert_frames(data: List[dict]):
    try:
        for frame in data:
            if not validate_input(frame):
                return {"status": False, "message": "Input must be a dictionary"}
        
        frame_controller = FrameController()
        successed = await frame_controller.insert_frames(data)
        
        if successed:
            return {"status": True}
        else:
            return {"status": False, "error_code": 202, "error_message": "Failed to insert frames."}
    except Exception as err:
        return {"status": False, "error_code": 404, "error_message": str(err)}

@router.put("/frames")
async def update_frames(data: List[dict]):
    try:
        frame_controller = FrameController()
        successed = await frame_controller.update_frames(data)
        
        if successed:
            return {"status": True}
        else:
            return {"status": False, "error_code": 202, "error_message": "Failed to update frames."}
    except Exception as err:
        raise HTTPException(status_code=404, detail=str(err))

@router.delete("/frames")
async def delete_frames(data: List[str]):
    try:
        frame_controller = FrameController()
        successed = await frame_controller.delete_frames(data)
        
        if successed:
            return {"status": True}
        else:
            return {"status": False, "error_code": 202, "error_message": "Failed to delete frames."}
    except Exception as err:
        raise HTTPException(status_code=404, detail=str(err))
