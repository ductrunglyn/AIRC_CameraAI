#!/usr/bin/env python3
"""Đo chi phí từng chặng của đường nhận diện, trên khung hình THẬT có mặt người.

Vì sao cần tách chặng: khi hệ thống chậm, ba nguyên nhân dưới đây có cách chữa
ngược nhau — giảm cỡ ảnh dò, giảm nhịp tính đặc trưng, hay tắt nhận diện hành vi.
Không đo tách ra thì chỉ đoán.

CẢNH BÁO KHI ĐỌC SỐ: script này chạy SONG SONG với hệ thống thật (3 camera đang
quay, chiếm sẵn ~1,5 lõi). Con số ở đây là chi phí khi máy ĐANG BẬN — đúng với
lúc vận hành thật, nhưng cao hơn nếu đo trên máy rảnh.

Dùng:  python scripts/do-hieu-nang-ai.py <video.mp4|thư_mục_ảnh> [số_lượt]
"""

import os
import sys
import time

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def thong_ke(ms):
    s = sorted(ms)
    n = len(s)
    return {
        "p50": s[n // 2],
        "p95": s[min(n - 1, int(n * 0.95))],
        "min": s[0],
        "max": s[-1],
        "tb": sum(s) / n,
    }


def in_dong(ten, ms, ghi_chu=""):
    t = thong_ke(ms)
    fps = 1000.0 / t["p50"] if t["p50"] > 0 else 0
    print(f"{ten:<36} {t['p50']:>8.1f} {t['p95']:>8.1f} {t['max']:>8.1f} {fps:>9.1f}  {ghi_chu}")


def lay_khung(duong, toi_da=40):
    """Lấy các khung hình có ít nhất một khuôn mặt."""
    from modules.multi_task import face_engine
    engine = face_engine.get_engine()

    khung_co_mat = []
    if os.path.isdir(duong):
        # Thư mục ảnh: đọc theo thứ tự tên tệp, xét mọi ảnh.
        for ten in sorted(os.listdir(duong)):
            if len(khung_co_mat) >= toi_da:
                break
            if not ten.lower().endswith((".jpg", ".jpeg", ".png")):
                continue
            f = cv2.imread(os.path.join(duong, ten))
            if f is not None and engine.detect(f):
                khung_co_mat.append(f)
        return khung_co_mat

    # Bản OpenCV trên máy này không mở được tệp bằng FFmpeg ("can't be used to
    # capture by name") — thử FFmpeg trước, không được thì dùng bộ đọc mặc định.
    cap = cv2.VideoCapture(duong, cv2.CAP_FFMPEG)
    if not cap.isOpened():
        cap = cv2.VideoCapture(duong)
    i = 0
    while len(khung_co_mat) < toi_da:
        ok, f = cap.read()
        if not ok:
            break
        i += 1
        if i % 5:
            continue
        if engine.detect(f):
            khung_co_mat.append(f)
    cap.release()
    return khung_co_mat


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    duong = sys.argv[1]
    LUOT = int(sys.argv[2]) if len(sys.argv) > 2 else 30

    from modules import AI_NUM_THREADS, resolve_torch_device
    from modules.multi_task import face_engine

    print(f"Thiết bị PyTorch: {resolve_torch_device()} | trần luồng CPU: {AI_NUM_THREADS or 'mặc định thư viện'}")
    print("Đang nạp mô hình và tìm khung hình có mặt người...")

    engine = face_engine.get_engine()
    khung = lay_khung(duong)
    if not khung:
        print("❌ Không tìm được khung hình nào có mặt người trong nguồn này.")
        sys.exit(1)
    h, w = khung[0].shape[:2]
    print(f"Đã lấy {len(khung)} khung {w}x{h} có mặt người. Chạy {LUOT} lượt mỗi phép đo.\n")

    print(f"{'Phép đo':<36} {'p50 ms':>8} {'p95 ms':>8} {'max ms':>8} {'~fps':>9}")
    print("-" * 78)

    # --- 1. Dò khuôn mặt (SCRFD) ---
    ms = []
    for i in range(LUOT):
        f = khung[i % len(khung)]
        t = time.perf_counter()
        dets = engine.detect(f)
        ms.append((time.perf_counter() - t) * 1000)
    in_dong("Dò khuôn mặt (SCRFD)", ms, f"{len(dets)} mặt/khung")

    # --- 2. Tính đặc trưng (ArcFace) cho MỘT khuôn mặt ---
    f0 = khung[0]
    dets0 = engine.detect(f0)
    if dets0:
        ms = []
        for _ in range(LUOT):
            t = time.perf_counter()
            engine.embed_boxes(f0, dets0[:1])
            ms.append((time.perf_counter() - t) * 1000)
        in_dong("Tính đặc trưng ArcFace (1 mặt)", ms)

    # --- 3. Dò + đặc trưng cho toàn khung (chi phí thật mỗi khung có người) ---
    ms = []
    for i in range(LUOT):
        f = khung[i % len(khung)]
        t = time.perf_counter()
        d = engine.detect(f)
        if d:
            engine.embed_boxes(f, d)
        ms.append((time.perf_counter() - t) * 1000)
    in_dong("Dò + đặc trưng cả khung", ms)

    # --- 4. Toàn bộ đường xử lý một khung, theo từng tổ hợp bật/tắt ---
    #
    # Ba công tắc face/person/action bật tắt được lúc chạy, và chi phí của chúng
    # rất khác nhau. Đo riêng từng tổ hợp mới trả lời được câu "tắt cái nào thì
    # nhẹ đi bao nhiêu" bằng số, thay vì đoán.
    try:
        from modules.multi_task import face_tracker
        from modules.multi_task.multi_task_model_v3 import multy_task_model, load_models

        import mediapipe as mp
        from modules.multi_task import config as cfg

        model_face_person, model_face_id, class_face_id, lstm_classifier, device = load_models()
        pose_detector = mp.solutions.pose.Pose(min_detection_confidence=0.5,
                                               min_tracking_confidence=0.5)
        co_dinh = (model_face_person, model_face_id, class_face_id, pose_detector,
                   lstm_classifier, cfg.LABELS_ACTION, cfg.MP_TO_COCO_MAP)

        to_hop_do = [
            (dict(run_faceid_emotionid=True, run_action=False, run_person=False), "chỉ khuôn mặt"),
            (dict(run_faceid_emotionid=True, run_action=False, run_person=True), "mặt + người"),
        ]
        # Phân tích hành vi đã khoá (config.PHAN_TICH_HANH_VI_DA_DUNG): mô hình không
        # được nạp nên không đo.
        if lstm_classifier is not None:
            to_hop_do.append((dict(run_faceid_emotionid=True, run_action=True, run_person=True),
                              "mặt + người + hành vi"))
        for to_hop, nhan in to_hop_do:
            tracker = face_tracker.FaceTracker()
            buffer_window = []
            ms = []
            for i in range(LUOT):
                f = khung[i % len(khung)].copy()
                t = time.perf_counter()
                multy_task_model(f, *co_dinh, buffer_window, device,
                                 tracker=tracker, observe_enroll=False, **to_hop)
                ms.append((time.perf_counter() - t) * 1000)
            in_dong(f"TOÀN BỘ một khung — {nhan}", ms)
    except Exception as e:
        print(f"{'TOÀN BỘ một khung':<36} không đo được: {e}")

    print("-" * 78)
    print("~fps = 1000/p50, tức trần lý thuyết của MỘT luồng khi máy đang bận như hiện tại.")


if __name__ == "__main__":
    main()
