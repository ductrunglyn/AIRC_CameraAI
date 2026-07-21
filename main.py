# import os
# import sys

# from modules.storage.main import main

# if __name__ == '__main__':
#     main()

from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from requests import request
from modules.storage.main import start_recording, stop_recording, check_connection_url

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)

@app.post("/start")
async def start(request: Request):
    body = await request.json()
    camera_id = body.get("camera_id")
    connection_string = body.get("connection_string")
    
    result = start_recording(camera_id, connection_string)

    if result == "started":
        return {"status": "started"}
    if result == "already_running":
        return {"status": "already_running"}

    # Camera unreachable / cannot open stream → surface a real error so the UI
    # shows a failure instead of silently displaying a blank/stale frame.
    raise HTTPException(
        status_code=502,
        detail="Không mở được camera: host:port RTSP không tới được hoặc sai URL/thông tin đăng nhập.",
    )

@app.post("/stop")
def stop():
    stop_recording()
    return {"status": "stopped"}

@app.get("/check_connection")
def check_connection(url: str):
    return check_connection_url(url) 
