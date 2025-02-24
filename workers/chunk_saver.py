from database.dba.video_chunk_dba import VideoChunkDBA
from services.queue_manager import chunk_save_queue

def save_chunks_worker():
    video_chunk_dba = VideoChunkDBA()
    while True:
        video_chunk_dbo = chunk_save_queue.get()
        if video_chunk_dbo is None:
            continue
        try:
            chunk_id = video_chunk_dba.insert_one(video_chunk_dbo)
            if chunk_id:
                print(f"Saved chunk {video_chunk_dbo.chunk_number} with ID {chunk_id}")
            else:
                print(f"Error saving chunk {video_chunk_dbo.chunk_number}")
        except Exception as e:
            print(f"Error in worker: {e}")
