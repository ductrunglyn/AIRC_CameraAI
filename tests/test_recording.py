"""Kiểm thử các BẤT BIẾN của luồng quay và cấu hình thiết bị.

Cũng như bộ kiểm thử phía Node, mỗi bài ở đây tái hiện một lỗi đã thật sự xảy ra.

Chạy:  python -m unittest discover -s tests -p 'test_*.py' -v
       (từ thư mục gốc dự án, trong môi trường conda AIRC_Camera)
"""

import os
import queue
import sys
import threading
import time
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import numpy as np
import cv2


class TestMpsWatermark(unittest.TestCase):
    """LỖI THẬT (14/8): đặt PYTORCH_MPS_HIGH_WATERMARK_RATIO=0.5 mà để nguyên
    ngưỡng low mặc định 1.4. PyTorch bắt buộc low <= high, nên bộ cấp phát MPS ném
    'invalid low watermark ratio 1.4' ngay lúc YOLO gọi .to('mps'), load_models()
    chết, và TOÀN BỘ nhận diện ngừng hoạt động suốt nhiều giờ."""

    def test_low_khong_duoc_lon_hon_high(self):
        import modules  # đặt biến môi trường lúc nhập

        high = float(os.environ["PYTORCH_MPS_HIGH_WATERMARK_RATIO"])
        low = float(os.environ["PYTORCH_MPS_LOW_WATERMARK_RATIO"])
        self.assertLessEqual(
            low, high,
            f"low ({low}) phải <= high ({high}), nếu không MPS ném lỗi và mô hình không nạp được",
        )
        self.assertGreater(high, 0, "high phải dương")

    def test_mps_that_su_cap_phat_duoc(self):
        import torch

        if not torch.backends.mps.is_available():
            self.skipTest("máy không có MPS")
        x = torch.randn(256, 256, device="mps") @ torch.randn(256, 256, device="mps")
        self.assertEqual(tuple(x.shape), (256, 256))


class TestUploadInvariant(unittest.TestCase):
    """LỖI THẬT (13/8): bản ghi video được tạo lúc MỞ đoạn quay, nên mọi lần upload
    hỏng — kể cả chỉ là Ctrl-C giữa chừng — để lại một dòng vĩnh viễn không có
    video, hiện lên danh sách là 'Không có sẵn'.

    Bất biến phải giữ: upload thành công -> đúng một bản ghi CÓ URL;
                       upload thất bại   -> KHÔNG bản ghi nào, và giữ lại tệp."""

    def setUp(self):
        import modules.storage.main as M

        self.M = M
        self.calls = []

        class FakeResp:
            def __init__(self, code=200, payload=None):
                self.status_code = code
                self._p = payload or {}
                self.text = str(payload)

            def json(self):
                return self._p

        def fake_post(url, **kw):
            self.calls.append(("POST", url))
            if url.endswith("/videos"):
                return FakeResp(200, {"data": {"_id": "FAKE_ID"}})
            return FakeResp(200, {})

        def fake_put(url, **kw):
            self.calls.append(("PUT", url, kw.get("json", {}).get("video_url")))
            return FakeResp(204, {})  # 204 là mã THẬT của endpoint này

        def fake_delete(url, **kw):
            self.calls.append(("DELETE", url))
            return FakeResp(200, {})

        self._orig = (M.requests.post, M.requests.put, M.requests.delete,
                      M.assign_unknown_ids, M.group_unique_actions_by_person, M.transform_data)
        M.requests.post, M.requests.put, M.requests.delete = fake_post, fake_put, fake_delete
        M.assign_unknown_ids = lambda d: d
        # Trả về ĐÚNG hình dạng thật: dict {tên: [lượt xuất hiện]}, và tên là
        # người ĐÃ nhận ra. Trả về list như trước thì `dang_luu_duoc` vỡ ngay,
        # còn trả về người lạ không kèm khuôn mặt thì cả đoạn bị bỏ đúng theo
        # luật mới — bài kiểm sẽ đỏ vì lý do chẳng liên quan gì tới nó.
        M.group_unique_actions_by_person = lambda d: {"Nguyen Van Trung": [{"faces": []}]}
        M.transform_data = lambda g, vid, base: (self.luot, ["PER001"] if self.luot else [])
        self.luot = [{"video_id": None, "person_id": "P1"}]

    def tearDown(self):
        M = self.M
        (M.requests.post, M.requests.put, M.requests.delete,
         M.assign_unknown_ids, M.group_unique_actions_by_person, M.transform_data) = self._orig

    def _chay(self, upload_impl, name):
        M = self.M
        M.cloudinary.uploader.upload = upload_impl
        M.UPLOAD_RETRIES = 2
        q = queue.Queue()
        path = os.path.join(M.VIDEO_DIR, f"unittest_{name}.mp4")
        with open(path, "wb") as f:
            f.write(b"\x00" * 2048)
        q.put(("2026-01-01T00:00:00Z", "2026-01-01T00:00:09Z", path, [{"x": 1}], "CAM_TEST"))
        t = threading.Thread(target=M.upload_video, args=(q,), daemon=True)
        t.start()
        q.join()
        time.sleep(0.2)
        for p in (path, os.path.join(M.PENDING_DIR, os.path.basename(path))):
            if os.path.exists(p):
                os.remove(p)
        return self.calls

    def test_upload_thanh_cong_tao_dung_mot_ban_ghi_co_url(self):
        ok = lambda p, **kw: {"secure_url": "https://res.cloudinary.com/x/video/upload/v1/a.mp4", "bytes": 2048}
        calls = self._chay(ok, "ok")
        tao = [c for c in calls if c[0] == "POST" and c[1].endswith("/videos")]
        gan_url = [c for c in calls if c[0] == "PUT"]
        xoa = [c for c in calls if c[0] == "DELETE"]
        self.assertEqual(len(tao), 1, "phải tạo đúng một bản ghi")
        self.assertTrue(gan_url and gan_url[0][2], "bản ghi phải được gắn video_url")
        self.assertEqual(len(xoa), 0, "không được xoá bản ghi khi upload thành công")

    def test_upload_that_bai_khong_tao_ban_ghi_nao(self):
        def hong(p, **kw):
            raise RuntimeError("mạng hỏng")

        calls = self._chay(hong, "fail")
        tao = [c for c in calls if c[0] == "POST" and c[1].endswith("/videos")]
        self.assertEqual(
            len(tao), 0,
            "upload hỏng thì KHÔNG được tạo bản ghi — đó là nguồn gốc của các dòng 'Không có sẵn'",
        )

    def test_khong_co_luot_nguoi_nao_thi_khong_tai_len(self):
        """2/10/2026: chỉ lưu video có người. Đoạn mà mọi lượt đều bị bỏ (quá
        ngắn, người lạ không có khuôn mặt) thì không được lên Cloudinary."""
        da_tai = []
        self.luot = []
        calls = self._chay(lambda p, **kw: da_tai.append(p) or {"secure_url": "u", "bytes": 1}, "trong")
        self.assertEqual(da_tai, [], "không được tải lên Cloudinary")
        self.assertEqual([c for c in calls if c[0] == "POST"], [], "không được tạo bản ghi video")

    def test_luot_xuat_hien_gan_dung_video_id(self):
        ok = lambda p, **kw: {"secure_url": "https://res.cloudinary.com/x/video/upload/v1/c.mp4", "bytes": 2048}
        self._chay(ok, "vid")
        self.assertEqual(self.luot[0]["video_id"], "FAKE_ID")

    def test_ma_204_khong_bi_hieu_la_that_bai(self):
        """LỖI THẬT (14/8): endpoint metadata trả 204, code chỉ chấp nhận 200/201
        nên xoá luôn bản ghi vừa tạo."""
        ok = lambda p, **kw: {"secure_url": "https://res.cloudinary.com/x/video/upload/v1/b.mp4", "bytes": 2048}
        calls = self._chay(ok, "204")
        xoa = [c for c in calls if c[0] == "DELETE"]
        self.assertEqual(len(xoa), 0, "HTTP 204 là THÀNH CÔNG, không được xoá bản ghi")


class TestGioiHanCoVideo(unittest.TestCase):
    """LỖI THẬT (18/8 – 29/9/2026): người đứng liên tục trước CAM005 (1080p, mp4v)
    làm đoạn quay kéo dài đủ 300 s = 110–206 MB, mà Cloudinary gói miễn phí từ
    chối mọi video trên 100 MB (413). 18 đoạn kẹt lại trong videos_pending/."""

    def setUp(self):
        import modules.storage.main as M
        self.M = M

    def test_1080p_ghi_thanh_720p_giu_ti_le_canh_chan(self):
        self.assertEqual(self.M.co_ghi(1920, 1080), (1280, 720))
        w, h = self.M.co_ghi(1366, 768)
        self.assertEqual((w % 2, h % 2), (0, 0), "mp4v/YUV420 cần cạnh chẵn")

    def test_camera_nho_giu_nguyen(self):
        self.assertEqual(self.M.co_ghi(640, 480), (640, 480))

    def test_nguong_cat_doan_duoi_gioi_han_cloudinary(self):
        self.assertLess(self.M.SEGMENT_MAX_MB, 100)

    def test_file_cham_nguong_thi_cat_doan(self):
        import tempfile
        f = tempfile.NamedTemporaryFile(delete=False)
        self.addCleanup(os.remove, f.name)
        f.write(b"\0" * int(self.M.SEGMENT_MAX_MB * 1024 * 1024))
        f.close()
        self.assertTrue(self.M.qua_co(f.name, 30))
        self.assertFalse(self.M.qua_co(f.name, 31), "chỉ hỏi đĩa mỗi 30 khung")
        self.assertFalse(self.M.qua_co(None, 30))

    def test_ghi_bang_h264_va_nhan_ra_duoc(self):
        """Đường tải lên ~0,75 Mbps; mp4v 720p là 1,17 Mbps, H.264 0,55 Mbps.
        File H.264 thì tải thẳng, không bắt Cloudinary chuyển mã thêm bản nữa."""
        import tempfile
        p = os.path.join(tempfile.mkdtemp(), "t.mp4")
        w = self.M.mo_writer(p, 7.0, (640, 360))
        self.assertTrue(w.isOpened())
        for i in range(10):
            w.write(np.full((360, 640, 3), i * 20, np.uint8))
        w.release()
        if self.M.RECORD_CODEC == "avc1":
            self.assertTrue(self.M.la_h264(p), "máy này phải ghi được H.264")
        self.assertEqual(int(cv2.VideoCapture(p).get(cv2.CAP_PROP_FRAME_COUNT)), 10, "không được rơi khung")


if __name__ == "__main__":
    unittest.main(verbosity=2)
