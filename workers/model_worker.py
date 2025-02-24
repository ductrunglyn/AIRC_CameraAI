import multi_task_model_v2
import queue
import threading
import logging


class ModelWorker:
    def __init__(self):
        self.model = multi_task_model_v2()
        self.frame_queue = queue.Queue()
        self.worker_thread = threading.Thread(target=self.process_frames)
        self.worker_thread.start()
        
    def add_frame(self, frame):
        self.frame_queue.put(frame)
        
    def process_frames(self):
        while True:
            frame = self.frame_queue.get()
            if frame is None:
                continue
            
            try:
                # result = self.model.predict(frame)
                
                # logging.info(f"Model result: {result}")
            
            except Exception as e:
                logging.error(f"Error processing frame: {e}")
                continue
