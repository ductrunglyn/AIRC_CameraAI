# db_config.py
from urllib.parse import quote_plus
from dotenv import load_dotenv
import os

load_dotenv()

CONNECT = {
    "mongo": {
        "URL": os.getenv("URL"),
        "DATABASE": "Camera",
    }
}

SCHEMA = {
    "CAMERAS": "cameras",
    "DETECTIONS": "detections",
    "PERSONS": "people",
    "VIDEOS": "videos",
    "IMAGES": "images",
    "FRAMES": "frames",
    "LOCATIONS": "locations",
}

