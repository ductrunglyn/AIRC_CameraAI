
from services.camera_manager import CameraManager
from workers.model_worker import ModelWorker
from configs.camera_config import config

if __name__ == "__main__":
    # Connect to Camera
    model_worker = ModelWorker()
    camera_manager = CameraManager(config["camera_sources"], model_worker)
    camera_manager.start_processing()
