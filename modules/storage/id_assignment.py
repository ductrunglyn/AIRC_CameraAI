def calculate_iou(boxA, boxB):
    # Unpack
    xA1, yA1, xA2, yA2 = boxA
    xB1, yB1, xB2, yB2 = boxB

    # Intersection
    x_left = max(xA1, xB1)
    y_top = max(yA1, yB1)
    x_right = min(xA2, xB2)
    y_bottom = min(yA2, yB2)

    if x_right < x_left or y_bottom < y_top:
        return 0.0

    inter_area = (x_right - x_left) * (y_bottom - y_top)
    boxA_area = (xA2 - xA1) * (yA2 - yA1)
    boxB_area = (xB2 - xB1) * (yB2 - yB1)

    iou = inter_area / float(boxA_area + boxB_area - inter_area)
    return iou

def assign_unknown_ids(frame_data_sequence, iou_threshold=0.5):
    tracked = []  # List of dicts: {id, box}
    id_counter = 0
    output = []

    for frame in frame_data_sequence:
        current_frame_output = []
        
        image = frame["image"]
        # Khung SẠCH (chưa vẽ khung/tên đè lên) đi kèm để phần lưu lịch sử cắt mặt.
        # Bản trước dựng lại dict đầu ra chỉ với "image" và "person_infos", nên khoá
        # này bị vứt âm thầm: person_data lùi về dùng ảnh đã vẽ, và mọi ảnh mặt cắt
        # ra đều dính đường viền lẫn dòng chữ tên vắt ngang.
        clean = frame.get("clean", image)
        person_infos = frame["person_infos"]
        if isinstance(person_infos, dict):
            person_infos = [person_infos]

        for entry in person_infos:
            if entry["name"] != "Guest":
                current_frame_output.append(entry)
                continue

            matched_id = None
            for person in tracked:
                iou = calculate_iou(entry["person_box"], person["box"])
                if iou > iou_threshold:
                    matched_id = person["id"]
                    person["box"] = entry["person_box"]
                    break

            if matched_id is None:
                matched_id = f"guest_{id_counter}"
                id_counter += 1
                tracked.append({"id": matched_id, "box": entry["person_box"]})

            entry["name"] = matched_id
            current_frame_output.append(entry)

        output.append({"image": image, "clean": clean, "person_infos": current_frame_output})

    return output