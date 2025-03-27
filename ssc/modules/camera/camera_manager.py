import os
import sys


current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../"))
sys.path.append(project_root)

from modules.camera.camera import Camera

class CameraManager:
    def __init__(self, video_queue, frame_queue):
        self.cameras = {}
        self.video_queue = video_queue
        self.frame_queue = frame_queue

    def add_camera(self, camera_id, stream_url):
        if camera_id in self.cameras:
            return f"⚠️ Camera {camera_id} already exists!"
        
        self.cameras[camera_id] = Camera(camera_id, stream_url, self.video_queue, self.frame_queue)
        return f"✅ Camera {camera_id} added."
    
    def remove_camera(self, camera_id):
        if camera_id in self.cameras:
            self.cameras[camera_id].disconnect()
            del self.cameras[camera_id]
            return f"✅ Camera {camera_id} removed."
        return f"⚠️ Camera {camera_id} not found."
    
    def start_camera(self, camera_id, duration=10):
        if camera_id in self.cameras:
            self.cameras[camera_id].start_recording(duration)
            return f"🎥 Started recording {camera_id} for {duration} seconds."
        return f"⚠️ Camera {camera_id} not found."

    def stop_camera(self, camera_id):
        if camera_id in self.cameras:
            self.cameras[camera_id].stop_recording()
            return f"⏹️ Stopped recording {camera_id}."
        return f"⚠️ Camera {camera_id} not found."

    def list_cameras(self):
        return list(self.cameras.keys())
    
    def toggle_model(self, camera_id):
        current_state = self.cameras[camera_id].model_enabled
        
        if camera_id in self.cameras:
            self.cameras[camera_id].toggle_model(not current_state)
            return f"✅ Model toggled for {camera_id}."
        return f"⚠️ Camera {camera_id} not found."

    # def ping(self, cam_id):
    #     if cam_id not in self.cameras:
    #         return {"status": "error", "message": "Camera not found"}
    #     if not self.cameras[cam_id].running:
    #         return {"status": "error", "message": "Camera not running"}
    #     return {"status": "ok" if self.cameras[cam_id].ping() else "error"}
