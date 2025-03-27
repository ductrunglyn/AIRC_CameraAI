import os
import sys
from flask import Flask, Response, render_template
from flask_socketio import SocketIO

current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from ssc.modules.storage.main import generate_stream

app = Flask(__name__)
socketio = SocketIO(app, cors_allowed_origins="*")


@app.route('/video_feed')
def video_feed():
    return Response(generate_stream(), mimetype='multipart/x-mixed-replace; boundary=frame')

if __name__ == '__main__':
    socketio.run(app, debug=True)
    