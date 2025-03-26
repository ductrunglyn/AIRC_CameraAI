import os
import sys
from flask import Flask, Response, render_template
from flask_socketio import SocketIO

current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../"))
sys.path.append(project_root)

from ssc.modules.storage.main import main, generate_stream

app = Flask(__name__)
socketio = SocketIO(app)


@app.route('/video_feed')
def video_feed():
    return Response(generate_stream(), mimetype='multipart/x-mixed-replace; boundary=frame')

if __name__ == '__main__':
    # app.run(host='0.0.0.0', port=5000)
    main()
    socketio.run(app, debug=True)
    