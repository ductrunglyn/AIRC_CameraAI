import cv2
import threading
import time
import os
import json
import redis
from datetime import datetime, timezone

import sys

current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../"))
sys.path.append(project_root)

from modules.storage.save_metadata import create_video, save_video
from modules.face_model.model_processor import ModelProcessor

VIDEO_DIR = "ssc/videos"

class Camera:
    def __init__(self, camera_id, stream_url, video_queue, frame_queue, model=None):
        self.camera_id = camera_id
        self.stream_url = stream_url
        self.cap = None
        self.recording = False
        self.model_enabled = False
        self.model_processor = ModelProcessor(model)
        self.redis_client = redis.StrictRedis(host='localhost', port=6379, db=0)
        self.video_queue = video_queue  # ✅ Store queue reference
        self.frame_queue = frame_queue
        self.thread = None

    def connect(self):
        """Connect to the camera stream."""
        self.cap = cv2.VideoCapture(0)  # Change to `self.stream_url` if needed
        if not self.cap.isOpened():
            raise Exception(f"❌ Cannot connect to camera {self.camera_id}")   
    
    def start_recording(self, duration=10):
        """Start recording video."""
        if self.cap is None:
            self.connect()

        self.recording = True
        self.thread = threading.Thread(target=self._record_loop, args=(duration,), daemon=True)
        self.thread.start()
        
    def _record_loop(self, duration):
        """Internal method to handle recording and queueing."""
        width = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = self.cap.get(cv2.CAP_PROP_FPS) or 10
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')

        index = 0

        while self.recording:
            # start_time = time.time()
            video_start_time = datetime.utcnow().replace(tzinfo=timezone.utc)

            # ✅ Generate `video_id` BEFORE recording starts
            video = create_video(start_time=video_start_time, end_time=video_start_time, camera_id=self.camera_id)
            video_id = save_video(video)

            video_path = os.path.join(VIDEO_DIR, f"segment_{self.camera_id}_{index}.mp4")
            out = cv2.VideoWriter(video_path, fourcc, fps, (width, height))

            frame_list = []
            
            print(f"🎥 Recording segment {index} for {self.camera_id} (Video ID: {video_id})")

            while self.recording and (datetime.utcnow().replace(tzinfo=timezone.utc) - video_start_time).total_seconds() < duration:
                ret, frame = self.cap.read()
                if not ret:
                    print(f"⚠️ Camera {self.camera_id} read error!")
                    break

                timestamp = datetime.utcnow().replace(tzinfo=timezone.utc)
                person_ids = self.model_processor.process(frame) if self.model_enabled else []

                if person_ids:
                    frame_number = len(frame_list) + 1
                    frame_list.append(frame_number)
                    self.frame_queue.put((video_id, frame_number, timestamp, person_ids))
                    # self.frame_queue.put({
                    #     "video_id": video_id,  # ✅ Now every frame has a `video_id`
                    #     "frame_number": frame_number,
                    #     "timestamp": timestamp,
                    #     "person_ids": person_ids
                    # })

                # ✅ Store latest frame in Redis
                _, buffer = cv2.imencode('.jpg', frame)
                self.redis_client.set(f"latest_frame_{self.camera_id}", buffer.tobytes())
                self.redis_client.set(f"latest_detection_{self.camera_id}", json.dumps({
                    "ids": person_ids,
                    "timestamp": timestamp.isoformat()
                }))

                out.write(frame)
                time.sleep(1 / fps)

            out.release()
            video_end_time = datetime.utcnow().replace(tzinfo=timezone.utc)

            # ✅ Update `video_id` metadata with end_time
            # update_video(video_id, {"end_time": video_end_time})

            print(f"✅ Saved video {video_id} for {self.camera_id}: {video_path} (Frames detected: {len(frame_list)})")

            # self.video_queue.put({
            #     "video_id": video_id,
            #     "video_path": video_path,
            #     "end_time": video_end_time,
            #     "frames_detected": frame_list
            # })
            
            self.video_queue.put((video_id, video_end_time, video_path, frame_list))

            index += 1

    def stop_recording(self):
        """Stop recording."""
        self.recording = False
        if self.thread:
            self.thread.join()
        
    def disconnect(self):
        """Close camera connection."""
        if self.cap:
            self.cap.release()
            cv2.destroyAllWindows()
            self.cap = None
            
    def toggle_model(self, enable: bool):
        """Enable or disable model processing."""
        self.model_enabled = enable
        status = "enabled" if enable else "disabled"
        print(f"🛠 Model processing {status} for camera {self.camera_id}")
