#!/usr/bin/env python
"""Xin quyền Camera một lần cho chính chương trình Python chạy máy chủ AI.

VÌ SAO KHÔNG DÙNG OPENCV ĐỂ XIN QUYỀN
OpenCV có gọi xin quyền, nhưng lời xin đó chạy bất đồng bộ còn OpenCV thì trả về
thất bại ngay lập tức, không chờ người dùng bấm. Kết quả là mọi lần mở camera đều
hỏng với dòng:

    OpenCV: not authorized to capture video (status 0), requesting...

Chữ "status 0" nghĩa là macOS CHƯA TỪNG HỎI về chương trình này. Tệp này gọi
thẳng AVFoundation và ĐỨNG CHỜ tới lúc người dùng trả lời, nên hộp thoại kịp hiện
và câu trả lời kịp được ghi lại.

VÌ SAO PHẢI CHẠY QUA LAUNCHD
macOS ghi quyền cho "tiến trình chịu trách nhiệm". Chạy trong Terminal thì Terminal
chịu trách nhiệm, quyền ghi cho Terminal — máy chủ AI khởi động lúc đăng nhập lại
không có Terminal nào nên vẫn bị chặn. Chạy dưới launchd thì không có ứng dụng nào
đứng trên, chính tệp python này chịu trách nhiệm và được cấp quyền riêng. Quyền đó
còn mãi, kể cả sau khi khởi động lại máy.

    ./scripts/setup-camera-permission.sh

LƯU Ý: quyền gắn với ĐÚNG tệp nhị phân python này (theo đường dẫn và mã băm). Cài
lại hay nâng cấp Python trong môi trường AIRC_Camera sẽ làm mất quyền, phải chạy
lại tệp này một lần nữa.
"""
import os
import sys
import threading
import time

STATUS = {0: "chưa từng hỏi", 1: "bị hạn chế", 2: "đã bị từ chối", 3: "đã được phép"}


def request_permission(timeout=180):
    try:
        import AVFoundation as AV
    except ImportError:
        print("❌ Thiếu thư viện pyobjc. Cài bằng:")
        print("   pip install pyobjc-framework-AVFoundation")
        return None

    status = AV.AVCaptureDevice.authorizationStatusForMediaType_(AV.AVMediaTypeVideo)
    print(f"Trạng thái quyền hiện tại: {status} ({STATUS.get(status, '?')})")

    if status == 3:
        return True
    if status in (1, 2):
        print("\n❌ Quyền đang bị từ chối. macOS không hỏi lại nữa, phải bật tay:")
        print("   System Settings > Privacy & Security > Camera")
        print(f"   Bật công tắc cho mục: {sys.executable}")
        return False

    print("\n⏳ Đang xin quyền — hộp thoại sẽ hiện trên màn hình. Hãy bấm 'Cho phép'/'OK'.")
    answered = threading.Event()
    box = {}

    def done(granted):
        box["granted"] = bool(granted)
        answered.set()

    AV.AVCaptureDevice.requestAccessForMediaType_completionHandler_(AV.AVMediaTypeVideo, done)
    if not answered.wait(timeout):
        print(f"❌ Hết {timeout} giây mà chưa thấy trả lời. Có thể hộp thoại chưa hiện.")
        return False
    return box.get("granted", False)


def verify():
    """Mở camera thật bằng OpenCV — quyền có trên giấy chưa chắc dùng được."""
    import cv2

    from modules.storage import mac_cameras

    order = mac_cameras.logical_order()
    if not order:
        print("⚠️ Không liệt kê được camera nào.")
        return False
    ok_any = False
    for logical, dev in enumerate(order):
        cap = cv2.VideoCapture(dev["index"], cv2.CAP_AVFOUNDATION)
        good = False
        if cap.isOpened():
            time.sleep(0.8)
            for _ in range(6):
                ret, frame = cap.read()
                if ret and frame is not None:
                    h, w = frame.shape[:2]
                    print(f"  ✅ camera {logical} ({dev['name']}) — đọc được {w}x{h}")
                    good = True
                    break
                time.sleep(0.2)
        if not good:
            print(f"  ❌ camera {logical} ({dev['name']}) — không đọc được hình")
        cap.release()
        time.sleep(0.4)
        ok_any = ok_any or good
    return ok_any


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    print(f"Python đang xin quyền: {sys.executable}")
    print(f"Tiến trình cha (1 = launchd): {os.getppid()}\n")

    granted = request_permission()
    if granted is None:
        sys.exit(2)
    if not granted:
        print("\n❌ Chưa được cấp quyền.")
        sys.exit(1)

    print("\n✅ Đã được cấp quyền. Kiểm tra lại bằng cách mở từng camera:\n")
    sys.exit(0 if verify() else 1)
