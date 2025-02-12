import redis 
from rq import Worker, Queue, Connection

redis.conn = redis.Redis(host='localhost', port=6379, db=0)
video_queue = Queue('video_queue', connection=redis.conn)

if __name__ == "__main__":
    with Connection(redis.conn):
        worker = Worker([video_queue])
        worker.work()