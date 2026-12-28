"""Ghi danh không chạm — điều khiển bằng khuôn mặt và cử chỉ.

    devices.py  camera nào có loa và micro
    voice.py    đọc lời hướng dẫn ra loa, giữ cờ đang-nói để phần nghe khỏi tự nghe mình
    pose.py     đo đủ 5 góc mặt từ 5 điểm mốc của SCRFD
    gesture.py  ba cử chỉ tay, chỉ nạp mô hình khi thật sự cần
    prompts.py  toàn bộ lời thoại
    session.py  máy trạng thái nối tất cả lại

Giai đoạn A và B. Nhận dạng giọng nói (C) và đọc căn cước (D) sẽ cắm vào đúng hai
cửa đã chừa sẵn trong session.py: supply_identity() và answer().
"""
