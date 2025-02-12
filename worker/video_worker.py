import redis 
from rq import Worker, Queue, Connection

redis_conn = redis.Redis(host='localhost', port=6379, db=0)
video_queue = Queue('video_queue', connection=redis_conn)

if __name__ == "__main__":
    with Connection(redis_conn):
        worker = Worker([video_queue])
        worker.work()