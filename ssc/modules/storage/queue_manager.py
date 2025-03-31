import queue

class QueueManager:
    """Singleton class to manage shared queues."""
    _instance = None  # Private instance variable

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(QueueManager, cls).__new__(cls)
            cls._instance.video_queue = queue.Queue()
            cls._instance.frame_queue = queue.Queue()
        return cls._instance  # Return the single instance

# ✅ Ensure all imports get the same instance
queue_manager = QueueManager()
