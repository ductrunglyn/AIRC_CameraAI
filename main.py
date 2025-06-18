# import os
# import sys

# from modules.storage.main import main

# if __name__ == '__main__':
#     main()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from modules.storage.main import start_recording, stop_recording

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/start")
def start():
    success = start_recording()
    return {"status": "started" if success else "already_running"}

@app.post("/stop")
def stop():
    stop_recording()
    return {"status": "stopped"}
