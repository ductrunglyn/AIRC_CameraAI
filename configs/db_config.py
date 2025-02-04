# config.py
from urllib.parse import quote_plus
from dotenv import load_dotenv
import os

load_dotenv()

# db_config.py
CONNECT = {
    "mongo": {
        "URL": os.getenv("URL"),  # Replace with your MongoDB URI
        "DATABASE": "SmartCamera",
        # "DATABASE": "test_data",
    }
}



SCHEMA = {
    "CAMERAS": "cameras",
    "FRAMES": "frames",
    "DETECTIONS": "detections",
    "PERSONS": "persons",
    "FACE_DETECTIONS": "face_detections",
    "TRACKS": "tracks",
    "FACES": "faces",
    "CHUNKS": "chunks"
}

