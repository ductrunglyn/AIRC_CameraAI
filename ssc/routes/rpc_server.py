from flask import Flask
from flask_jsonrpc import JSONRPC
import os
import sys



current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../"))
sys.path.append(project_root)

from modules.storage.queue_worker import start_workers
from modules.camera.camera_manager import CameraManager
from modules.storage.queue_manager import queue_manager


# Initialize Flask App
app = Flask(__name__)
jsonrpc = JSONRPC(app, "/api")

# Camera Manager
camera_manager = CameraManager(queue_manager.video_queue, queue_manager.frame_queue)

@jsonrpc.method("add_camera")
def add_camera(camera_id: str, stream_url: str) -> str:  # Thêm kiểu trả về:
    return camera_manager.add_camera(camera_id, stream_url)

@jsonrpc.method("remove_camera")
def remove_camera(camera_id: str) -> str:
    return camera_manager.remove_camera(camera_id)

@jsonrpc.method("start_camera")
def start_camera(camera_id: str, duration: int = 10) -> str:
    return camera_manager.start_camera(camera_id, duration)

@jsonrpc.method("stop_camera")
def stop_camera(camera_id: str) -> str:
    return camera_manager.stop_camera(camera_id)

@jsonrpc.method("switch_model")
def switch_model(camera_id: str, model_name: str):
    return camera_manager.switch_model(camera_id, model_name)

@jsonrpc.method("list_cameras")
def list_cameras() -> list:
    return camera_manager.list_cameras()

@jsonrpc.method("toggle_model")
def toggle_model(camera_id: str) -> str:
    return camera_manager.toggle_model(camera_id)

@jsonrpc.method("start_save_video") 
def start_save_video() -> str:
    start_workers(queue_manager.video_queue, queue_manager.frame_queue)
    return "Video saving started."

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
