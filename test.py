from bson import ObjectId
from modules.storage.save_metadata import create_video, update_video
from datetime import datetime, timezone

# video_id = create_video(
#         start_time=datetime.utcnow().replace(tzinfo=timezone.utc),
#         end_time=datetime.utcnow().replace(tzinfo=timezone.utc),
#         camera_id="683e767d07439f5864c1159d"
#     )
# print("Video saved with ID:", video_id)

update_video(
    video_id=ObjectId("68400b17796a173ba63496b8"),
    end_time=datetime.utcnow().replace(tzinfo=timezone.utc),
    video_url="https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    person_ids=["PER001", "PER002", "PER003"]
    )
print("Video updated successfully")


