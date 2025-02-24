import cv2
import time
import logging

class Camera:
    def __init__(self, source, reconnect_attemps=5, reconnect_interval=5):
        self.source = source
        self.reconnect_attemps = reconnect_attemps
        self.reconnect_interval = reconnect_interval
        self.camera = None
        self.connect()
        
    def connect(self):
        for i in range(self.reconnect_attemps):
            try:
                self.camera = cv2.VideoCapture(self.source)
                if self.camera.isOpened():
                    print(f"Connected to camera {self.source}")
                    break
            except Exception as e:
                print(f"Failed to connect to camera {self.source}: {e}")
                time.sleep(self.reconnect_interval)
        else:
            print(f"Failed to connect to camera {self.source} after {self.reconnect_attemps} attemps")
            
           
    def get_frame(self):
        if not self.capture or not self.capture.isOpened():
            logging.error(f"Camera {self.source} disconnected. Reconnecting...")
            self.connect()
        
        ret, frame = self.camera.read()
        if not ret:
            logging.error(f"Failed to get frame from {self.source}. Reconnecting...")
            self.connect()
            return None
        
        return frame
    
    def release(self):
        if self.camera:
            self.camera.release()
            print(f"Camera {self.source} released")