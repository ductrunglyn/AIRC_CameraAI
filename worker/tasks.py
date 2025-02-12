import redis 
from rq import Worker, Queue, Connection
from database.dba.video_chunk_dba import VideoChunkDBA
from database.dba.frame_dba import FrameDBA

redis.conn = redis.Redis(host='localhost', port=6379, db=0)

video_queue = Queue('video_queue', connection=redis.conn)
frame_queue = Queue('frame_queue', connection=redis.conn)

video_chunk_dba = VideoChunkDBA()   
frame_dba = FrameDBA()

def save_video_chunk(video_chunk):
    try:
        chunk_id = video_chunk_dba.save(video_chunk)
        print(f"Saved video chunk with id {chunk_id}")
        return chunk_id
    except Exception as e:
        print(f"Failed to save video chunk: {e}")
        return None
    
def save_frame(frame):
    try:
        frame_id = frame_dba.save(frame)
        print(f"Saved frame with id {frame_id}")
        return frame_id
    except Exception as e:
        print(f"Failed to save frame: {e}")
        return None