import threading
import time
from camera.camera_handler import Camera
from workers.model_worker import ModelWorker

class CameraManager:
    def __init__(self, sources, model_worker):
        self.cameras = {Camera(source) for source in sources}
        self.model_worker = model_worker
    
    def start(self):
        threads = []
        for cam in self.cameras:
            t = threading.Thread(target=self.process_camera, args=(cam,))
            t.start()
            threads.append(t)
        
        for t in threads:
            t.join()
    
    def process_camera(self, camera):
        while True:
            frame = camera.get_frame()
            if frame is not None:
                self.model_worker.add_frame(frame)  # Send frame to worker
            time.sleep(0.1)  # Prevents overloading 

    def monitor_cameras(self):
        while True:
            with self.lock:
                for source, camera in self.cameras.items():
                    if not camera.camera.isOpened():
                        camera.connect()
            time.sleep(5)    