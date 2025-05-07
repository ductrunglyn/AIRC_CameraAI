import os
import sys
from flask import Flask, Response, request, jsonify
from flask_socketio import SocketIO
import redis
from urllib.parse import urlparse
from flask_cors import CORS
current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from ssc.services.camera_service import *

app = Flask(__name__)
CORS(app, origins=["http://localhost:3000"])
socketio = SocketIO(app, cors_allowed_origins="*")

redis_client = redis.StrictRedis(host="localhost", port=6379, db=0)

@app.route('/video_feed')
def video_feed():
    return Response(generate_stream(redis_client), mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/check_camera', methods=['GET'])
def check_camera():
    """
    API kiểm tra kết nối camera.
    """
    camera_url = request.args.get('camera_url')
    if not camera_url:
        return jsonify({'status': False, 'message': 'Chưa truyền camera_url'}), 400

    # Xử lý kiểu dữ liệu camera_url
    try:
        if camera_url.isdigit():
            source = int(camera_url)
        else:
            source = camera_url
    except Exception:
        return jsonify({'status': False, 'message': 'camera_url không hợp lệ'}), 400

    # Nếu là RTSP thì kiểm tra nhanh cổng trước
    # if isinstance(source, str) and source.startswith('rtsp://'):
    #     if not quick_rtsp_check(source, timeout=2):
    #         return jsonify({'status': False, 'message': 'Không kết nối được tới cổng RTSP'}), 400

    # Thử lấy frame với timeout
    result = check_camera_with_timeout(source, timeout=15)
    status_code = 200 if result['status'] else 400
    return jsonify(result), status_code

if __name__ == '__main__':
    socketio.run(app, debug=True)
    