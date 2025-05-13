from save_metadata import *

def camera_and_person_data():
    cameras = [
        create_camera(ip_address="192.168.1.10", connection_url="rtsp://192.168.1.10:554", location="Entrance", resolution="4K", fps=60, status="active"),
        create_camera(ip_address="192.168.1.11", connection_url="rtsp://192.168.1.11:554", location="Lobby", resolution="1080p", fps=30, status="active"),
        create_camera(ip_address="192.168.1.12", connection_url="rtsp://192.168.1.12:554", location="Parking Lot", resolution="720p", fps=25, status="inactive"),
        create_camera(ip_address="192.168.1.13", connection_url="rtsp://192.168.1.13:554", location="Hallway", resolution="1080p", fps=60, status="active"),
        create_camera(ip_address="192.168.1.14", connection_url="rtsp://192.168.1.14:554", location="Office 1", resolution="4K", fps=30, status="maintenance"),
        create_camera(ip_address="192.168.1.15", connection_url="rtsp://192.168.1.15:554", location="Office 2", resolution="1080p", fps=30, status="active"),
        create_camera(ip_address="192.168.1.16", connection_url="rtsp://192.168.1.16:554", location="Stairway", resolution="720p", fps=25, status="inactive"),
        create_camera(ip_address="192.168.1.17", connection_url="rtsp://192.168.1.17:554", location="Backyard", resolution="4K", fps=60, status="active"),
        create_camera(ip_address="192.168.1.18", connection_url="rtsp://192.168.1.18:554", location="Warehouse", resolution="1080p", fps=30, status="maintenance"),
        create_camera(ip_address="192.168.1.19", connection_url="rtsp://192.168.1.19:554", location="Elevator", resolution="720p", fps=30, status="active"),
    ]

    camera_ids = [save_camera(camera) for camera in cameras]
    print("Camera IDs:", camera_ids)

    persons = [
        create_person(person_name="Alice Johnson", birth_date=datetime(1992, 5, 21), email="alice@example.com", phone_number="+123456781", face_feature=[0.12, 0.34, 0.56, 0.78]),
        create_person(person_name="Bob Smith", birth_date=datetime(1985, 11, 3), email="bob@example.com", phone_number="+123456782", face_feature=[0.21, 0.43, 0.65, 0.87]),
        create_person(person_name="Charlie Brown", birth_date=datetime(1998, 7, 14), email="charlie@example.com", phone_number="+123456783", face_feature=[0.32, 0.54, 0.76, 0.98]),
        create_person(person_name="David Lee", birth_date=datetime(1990, 1, 9), email="david@example.com", phone_number="+123456784", face_feature=[0.15, 0.37, 0.59, 0.81]),
        create_person(person_name="Emma Watson", birth_date=datetime(1995, 6, 30), email="emma@example.com", phone_number="+123456785", face_feature=[0.28, 0.49, 0.71, 0.92]),
        create_person(person_name="Frank Miller", birth_date=datetime(1987, 9, 25), email="frank@example.com", phone_number="+123456786", face_feature=[0.19, 0.41, 0.63, 0.85]),
        create_person(person_name="Grace Kim", birth_date=datetime(1993, 3, 12), email="grace@example.com", phone_number="+123456787", face_feature=[0.23, 0.45, 0.67, 0.89]),
        create_person(person_name="Henry Wilson", birth_date=datetime(1989, 12, 5), email="henry@example.com", phone_number="+123456788", face_feature=[0.30, 0.52, 0.74, 0.96]),
        create_person(person_name="Ivy Green", birth_date=datetime(1996, 8, 18), email="ivy@example.com", phone_number="+123456789", face_feature=[0.25, 0.47, 0.69, 0.91]),
        create_person(person_name="Jack Carter", birth_date=datetime(1991, 4, 27), email="jack@example.com", phone_number="+123456780", face_feature=[0.22, 0.44, 0.66, 0.88]),
    ]

    person_ids = [save_person(person) for person in persons]
    print("Person IDs:", person_ids)
def detection_data():
    # Danh sách các detection với Camera IDs và Person IDs có sẵn
    detections = [
        {"id_video": ObjectId("65f2b456abcde78901234567"), "bounding_box": (120, 180, 220, 270), "confidence": 0.93, "camera_id": "67c3df7708485ab221960957", "person_ids": ["67c3df7708485ab221960961"]},
        {"id_video": ObjectId("65f2b457abcdef7890123458"), "bounding_box": (90, 140, 210, 260), "confidence": 0.97, "camera_id": "67c3df7708485ab221960958", "person_ids": ["67c3df7708485ab221960962", "67c3df7708485ab221960963"]},
        {"id_video": ObjectId("65f2b458abcdef7890123459"), "bounding_box": (50, 90, 180, 230), "confidence": 0.88, "camera_id": "67c3df7708485ab221960959", "person_ids": ["67c3df7808485ab221960964"]},
        {"id_video": ObjectId("65f2b459abcdef789012345a"), "bounding_box": (110, 160, 230, 280), "confidence": 0.92, "camera_id": "67c3df7708485ab22196095a", "person_ids": ["67c3df7708485ab221960961", "67c3df7808485ab221960964"]},
        {"id_video": ObjectId("65f2b460abcdef789012345b"), "bounding_box": (70, 120, 190, 240), "confidence": 0.96, "camera_id": "67c3df7708485ab22196095b", "person_ids": []},
        {"id_video": ObjectId("65f2b461abcdef789012345c"), "bounding_box": (130, 190, 250, 300), "confidence": 0.90, "camera_id": "67c3df7708485ab22196095c", "person_ids": ["67c3df7708485ab221960962"]},
        {"id_video": ObjectId("65f2b462abcdef789012345d"), "bounding_box": (80, 130, 200, 250), "confidence": 0.94, "camera_id": "67c3df7708485ab22196095d", "person_ids": ["67c3df7708485ab221960963", "67c3df7808485ab221960965"]},
        {"id_video": ObjectId("65f2b463abcdef789012345e"), "bounding_box": (60, 110, 170, 220), "confidence": 0.91, "camera_id": "67c3df7708485ab22196095e", "person_ids": ["67c3df7708485ab221960961"]},
        {"id_video": ObjectId("65f2b464abcdef789012345f"), "bounding_box": (140, 200, 260, 310), "confidence": 0.89, "camera_id": "67c3df7708485ab22196095f", "person_ids": ["67c3df7708485ab221960962", "67c3df7708485ab221960963"]},
        {"id_video": ObjectId("65f2b465abcdef7890123460"), "bounding_box": (100, 150, 220, 270), "confidence": 0.95, "camera_id": "67c3df7708485ab221960960", "person_ids": []},
    ]

    # Tạo và lưu tất cả detection
    detection_ids = []
    for detection_data in detections:
        detection = create_detection(
            id_video=detection_data["id_video"],
            detection_time=datetime.utcnow(),
            bounding_box=detection_data["bounding_box"],
            confidence=detection_data["confidence"],
            camera_id=detection_data["camera_id"],
            person_ids=detection_data["person_ids"],
        )
        detection_ids.append(save_detection(detection))

    print("Detection IDs:", detection_ids)

def video_data():
    # Danh sách video với Camera IDs và Detection IDs mới
    videos = [
        {"start_time": datetime(2021, 10, 14, 15, 13, 20), "end_time": datetime(2021, 10, 14, 15, 20, 30), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1741159169/video_003_ggr5ej.avi", "camera_id": "67c3df7708485ab221960957", "detection_ids": ["67c3e10427f9fe7bc0a95b9c"]},
        {"start_time": datetime(2021, 10, 15, 12, 5, 10), "end_time": datetime(2021, 10, 15, 12, 15, 45), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1741159170/video_001_avalhm.avi", "camera_id": "67c3df7708485ab221960958", "detection_ids": ["67c3e10427f9fe7bc0a95b9d", "67c3e10527f9fe7bc0a95b9e"]},
        {"start_time": datetime(2021, 10, 16, 10, 30, 5), "end_time": datetime(2021, 10, 16, 10, 40, 20), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1741159170/video_004_g6rrju.avi", "camera_id": "67c3df7708485ab221960959", "detection_ids": ["67c3e10527f9fe7bc0a95b9f"]},
        {"start_time": datetime(2021, 10, 17, 9, 45, 15), "end_time": datetime(2021, 10, 17, 9, 55, 50), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1741159169/video_002_q2lpkc.avi", "camera_id": "67c3df7708485ab22196095a", "detection_ids": ["67c3e10527f9fe7bc0a95ba0"]},
        {"start_time": datetime(2021, 10, 18, 8, 20, 30), "end_time": datetime(2021, 10, 18, 8, 35, 10), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1741159169/video_006_vs7es8.avi", "camera_id": "67c3df7708485ab22196095b", "detection_ids": ["67c3e10627f9fe7bc0a95ba1"]},
        {"start_time": datetime(2021, 10, 19, 7, 10, 40), "end_time": datetime(2021, 10, 19, 7, 25, 55), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1741159169/video_005_onupk0.avi", "camera_id": "67c3df7708485ab22196095c", "detection_ids": ["67c3e10727f9fe7bc0a95ba2"]},
        {"start_time": datetime(2021, 10, 20, 6, 50, 15), "end_time": datetime(2021, 10, 20, 7, 10, 25), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1740891888/video_009_ivmqai.avi", "camera_id": "67c3df7708485ab22196095d", "detection_ids": ["67c3e10727f9fe7bc0a95ba3", "67c3e10727f9fe7bc0a95ba4"]},
        {"start_time": datetime(2021, 10, 21, 5, 30, 10), "end_time": datetime(2021, 10, 21, 5, 45, 30), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1740891887/video_008_rgsxhh.avi", "camera_id": "67c3df7708485ab22196095e", "detection_ids": ["67c3e10827f9fe7bc0a95ba5"]},
        {"start_time": datetime(2021, 10, 22, 4, 15, 50), "end_time": datetime(2021, 10, 22, 4, 30, 40), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1740891886/video_007_m8j5wy.avi", "camera_id": "67c3df7708485ab22196095f", "detection_ids": ["67c3e10727f9fe7bc0a95ba2", "67c3e10727f9fe7bc0a95ba3"]},
        {"start_time": datetime(2021, 10, 23, 3, 10, 20), "end_time": datetime(2021, 10, 23, 3, 25, 15), "url": "https://res.cloudinary.com/dg6ubze8d/video/upload/f_auto/v1741159169/video_005_onupk0.avi", "camera_id": "67c3df7708485ab221960960", "detection_ids": []},
    ]

    # Tạo và lưu tất cả video
    video_ids = []
    for video_data in videos:
        video = create_video(
            start_time=video_data["start_time"],
            end_time=video_data["end_time"],
            url=video_data["url"],
            camera_id=video_data["camera_id"],
            detection_ids=video_data["detection_ids"],
        )
        video_ids.append(save_video(video))

    print("Video IDs:", video_ids)


if __name__ == "__main__":
    # camera_and_person_data()
    # detection_data()
    video_data()