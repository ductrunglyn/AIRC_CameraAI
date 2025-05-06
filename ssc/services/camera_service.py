import os
import socket
import sys
from flask import Flask, Response, request, jsonify
from flask_socketio import SocketIO
import redis
import cv2
import time
import threading
from urllib.parse import urlparse

def generate_stream(redis_client):
    """Continuously fetches the latest processed frame from Redis"""
    while True:
        # print("🔄 Fetching frame...")
        frame_bytes = redis_client.get("latest_frame")
        if frame_bytes:
            # print("✅ Sent frame")
            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + frame_bytes + b"\r\n"
            )
        time.sleep(0.05)  # Reduce load on Redis

def quick_rtsp_check(rtsp_url, timeout=2):
    """
    Kiểm tra nhanh khả năng kết nối TCP tới host:port RTSP.
    """
    try:
        parts = urlparse(rtsp_url)
        host = parts.hostname
        port = parts.port or 554
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except Exception:
        return False

def try_open_camera(source, result):
    """
    Thử mở camera và lấy một frame.
    """
    cap = cv2.VideoCapture(source)
    if cap.isOpened():
        ret, frame = cap.read()
        cap.release()
        if ret and frame is not None:
            result['ok'] = True
            result['msg'] = 'Kết nối thành công và lấy được hình ảnh'
        else:
            result['ok'] = False
            result['msg'] = 'Kết nối được nhưng không lấy được hình'
    else:
        result['ok'] = False
        result['msg'] = 'Không kết nối được camera'

def check_camera_with_timeout(source, timeout=5):
    """
    Thử mở camera và lấy frame với timeout.
    """
    result = {}
    t = threading.Thread(target=try_open_camera, args=(source, result))
    t.start()
    t.join(timeout)
    if t.is_alive():
        return {'status': False, 'message': 'Timeout khi kết nối camera'}
    if result.get('ok'):
        return {'status': True, 'message': result['msg']}
    else:
        return {'status': False, 'message': result.get('msg', 'Không xác định lỗi')}