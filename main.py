# import os
# import sys

# from modules.storage.main import main

# if __name__ == '__main__':
#     main()

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
# from pydantic import BaseModel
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
    
    success = start_recording(camera_id, connection_string)
    return {"status": "started" if success else "already_running"}

@app.post("/stop")
def stop():
    stop_recording()
    return {"status": "stopped"}

@app.get("/check_connection")
def check_connection(url: str):
    return check_connection_url(url) 
