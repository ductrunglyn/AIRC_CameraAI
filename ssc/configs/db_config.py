# config.py
from urllib.parse import quote_plus
from dotenv import load_dotenv
import os

load_dotenv()

# db_config.py
CONNECT = {
    "mongo": {
        "URL": os.getenv("URL"),
        "DATABASE": "CameraAnNinh",
    }
}



SCHEMA = {
    "CAMERAS": "cameras",
    "DETECTIONS": "detections",
    "PERSONS": "persons",
    "VIDEOS": "videos",
}

