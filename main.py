from worker.tasks import video_queue, frame_queue

video_queue.enqueue('tasks.save_video_chunk', 'video_chunk')

frame_queue.enqueue('tasks.save_frame', 'frame')