"""Kiểm thử việc RÚT DÂY và CẮM LẠI camera.

LỖI THẬT (18/8): rút webcam USB ra thì giao diện vẫn báo Online, hình đứng cứng ở
khung cuối cùng, thiết bị không được nhả; cắm lại thì camera không tự lên. Nguyên
nhân: cap.read() trả về False mãi mãi chứ không ném lỗi, mà vòng quay cũ chỉ ngủ
50 ms rồi thử lại vô tận.

Chạy:  python -m unittest discover -s tests -p 'test_camera_reconnect.py' -v
"""

import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage import main as storage_main
from modules.storage import mac_cameras


class TestTrangThaiKetNoi(unittest.TestCase):
    """Camera mất kết nối KHÔNG được tính là đang phát."""

    def setUp(self):
        storage_main._workers.clear()
        self.addCleanup(storage_main._workers.clear)

    def _worker(self, cid, conn, state):
        w = storage_main.CameraWorker(cid, conn, camera_name=f"CAM00{cid} - thu")
        w.state = state
        storage_main._workers[w.camera_id] = w
        return w

    def test_camera_mat_ket_noi_khong_con_la_dang_phat(self):
        self._worker("1", "0", storage_main.RECONNECTING)
        self.assertFalse(
            storage_main.is_streaming(connection_string="0"),
            "báo đang phát thì giao diện hiện Online với một khung hình chết cứng",
        )

    def test_camera_binh_thuong_van_la_dang_phat(self):
        self._worker("1", "0", storage_main.RUNNING)
        self.assertTrue(storage_main.is_streaming(connection_string="0"))

    def test_probe_khong_coi_camera_mat_ket_noi_la_online(self):
        self._worker("1", "0", storage_main.RECONNECTING)
        with mock.patch.object(storage_main, "check_connection_url",
                               return_value={"status": "error", "message": "không mở được"}):
            kq = storage_main.probe_cameras([{"camera_id": "1", "connection_string": "0"}])
        self.assertNotEqual(kq["1"].get("reason"), "streaming")
        self.assertFalse(kq["1"]["online"])

    def test_as_dict_noi_ro_dang_noi_lai(self):
        w = self._worker("1", "0", storage_main.RECONNECTING)
        d = w.as_dict()
        self.assertEqual(d["state"], "reconnecting")
        self.assertFalse(d["connected"])


class TestDoiMaCameraDangChay(unittest.TestCase):
    """Xoá CAM004 thì backend dồn CAM005 -> CAM004 và báo máy AI đổi tên camera
    đang chạy, không phải dừng quay."""

    def setUp(self):
        storage_main._workers.clear()
        self.addCleanup(storage_main._workers.clear)

    def test_doi_ten_va_ma(self):
        w = storage_main.CameraWorker("abc", "1", camera_name="CAM005 - HUB CamUSB 1")
        storage_main._workers[w.camera_id] = w
        d = storage_main.rename_camera("abc", "CAM004 - HUB CamUSB 1")
        self.assertEqual(d["camera_code"], "CAM004")
        self.assertEqual(w.camera_name, "CAM004 - HUB CamUSB 1")
        self.assertTrue(w.speak_local, "camera USB vẫn dùng loa máy chủ sau khi đổi mã")

    def test_camera_khong_chay_thi_bo_qua(self):
        self.assertIsNone(storage_main.rename_camera("khong-co", "CAM001 - x"))


class TestThietBiConCam(unittest.TestCase):
    """Trước khi thử mở lại, hỏi macOS xem thiết bị còn đó không."""

    def test_so_camera_it_hon_thi_coi_nhu_chua_cam(self):
        w = storage_main.CameraWorker("1", "2", camera_name="CAM003 - thu")
        with mock.patch.object(mac_cameras, "list_devices", return_value=[{}, {}]):
            self.assertFalse(storage_main._device_present(w), "chỉ có 2 máy thì số 2 chưa tồn tại")

    def test_du_so_thiet_bi_thi_coi_nhu_da_cam(self):
        w = storage_main.CameraWorker("1", "2", camera_name="CAM003 - thu")
        with mock.patch.object(mac_cameras, "list_devices", return_value=[{}, {}, {}]):
            self.assertTrue(storage_main._device_present(w))

    def test_rtsp_thi_khong_tra_danh_sach_thiet_bi(self):
        w = storage_main.CameraWorker("1", "rtsp://a/b", camera_name="CAM002 - thu")
        with mock.patch.object(mac_cameras, "list_devices", return_value=[]):
            self.assertTrue(storage_main._device_present(w), "camera mạng không nằm trong danh sách thiết bị của máy")


class TestBangDoThieu(unittest.TestCase):
    """Đo hụt một thiết bị thì KHÔNG được coi là đã đo xong."""

    def setUp(self):
        self.cu = dict(mac_cameras._calib)
        self.addCleanup(lambda: mac_cameras._calib.update(self.cu))

    def test_bang_do_thieu_thiet_bi_thi_chua_tinh_la_da_do(self):
        thiet_bi = [
            {"unique_id": "A", "name": "may A", "builtin": True, "max_width": 1920, "max_height": 1080},
            {"unique_id": "B", "name": "may B", "builtin": False, "max_width": 2560, "max_height": 1440},
        ]
        mac_cameras._calib.update({
            "loaded": True,
            "signature": mac_cameras.signature(thiet_bi),
            "by_uid": {"A": 1},          # thiếu hẳn B
        })
        self.assertFalse(
            mac_cameras.is_calibrated(thiet_bi),
            "bảng thiếu mà nhận là đủ thì camera còn lại âm thầm mở nhầm máy",
        )

    def test_du_ca_hai_thi_moi_tinh_la_xong(self):
        thiet_bi = [
            {"unique_id": "A", "name": "may A", "builtin": True, "max_width": 1920, "max_height": 1080},
            {"unique_id": "B", "name": "may B", "builtin": False, "max_width": 2560, "max_height": 1440},
        ]
        mac_cameras._calib.update({
            "loaded": True,
            "signature": mac_cameras.signature(thiet_bi),
            "by_uid": {"A": 1, "B": 0},
        })
        self.assertTrue(mac_cameras.is_calibrated(thiet_bi))


if __name__ == "__main__":
    unittest.main()


class TestPhieuManh(unittest.TestCase):
    """Khớp rất chắc thì chốt nhanh hơn, nhưng khớp mập mờ vẫn phải đủ 3 phiếu."""

    def setUp(self):
        from modules.multi_task import face_tracker
        self.ft = face_tracker

    def _track(self):
        return self.ft.Track(1, (0, 0, 100, 100), None, 0.9)

    def test_hai_lan_khop_chac_la_chot(self):
        t = self._track()
        t.vote("Trung", 0.72)
        self.assertFalse(t.settled, "một lần vẫn chưa đủ, dù khớp chắc")
        t.vote("Trung", 0.68)
        self.assertTrue(t.settled, "hai lần khớp chắc = 4 phiếu, đủ để chốt")
        self.assertEqual(t.name, "Trung")

    def test_khop_map_mo_van_phai_du_ba_lan(self):
        t = self._track()
        t.vote("Trung", 0.42)
        t.vote("Trung", 0.44)
        self.assertFalse(t.settled, "khớp lẹt đẹt thì hai lần chưa được chốt")
        t.vote("Trung", 0.43)
        self.assertTrue(t.settled)

    def test_tat_di_thi_ve_dung_cach_dem_cu(self):
        with mock.patch.object(self.ft, "STRONG_SCORE", 0.0):
            t = self._track()
            t.vote("Trung", 0.95)
            t.vote("Trung", 0.95)
            self.assertFalse(t.settled, "tắt rồi thì khớp chắc cũng chỉ một phiếu")


class _CapGia:
    """VideoCapture giả: chạy theo kịch bản [(ok, giây_chờ), ...], hết kịch bản thì hụt."""

    def __init__(self, kich_ban=(), mo=True):
        import numpy as np
        self.kich_ban = list(kich_ban)
        self.mo = mo
        self.khung = np.zeros((8, 8, 3), np.uint8)

    def isOpened(self):
        return self.mo

    def get(self, prop):
        return 8

    def read(self):
        ok, cho = self.kich_ban.pop(0) if self.kich_ban else (False, 0.0)
        if cho:
            import time as _t
            _t.sleep(cho)
        return ok, (self.khung if ok else None)

    def release(self):
        pass


class TestCameraMang(unittest.TestCase):
    """Camera IP mất kết nối — đo 30/11/2026 bằng scripts/kpi/thu-mat-ket-noi.py.

    Trước khi sửa: camera treo (mất điện/đứt cáp) thì 31 giây giao diện mới báo
    mất hình; tắt quá 120 giây thì cả máy AI nạp lại, kéo các camera khác theo.
    """

    def _chay_noi_lai(self, conn, so_vong=5):
        import threading
        import time as _t
        w = storage_main.CameraWorker("mang", conn, camera_name="CAM998 - thu")
        w.running = True
        nap_lai = mock.Mock(return_value=False)
        do_lai = mock.Mock()
        with mock.patch.object(storage_main, "RECONNECT_DELAY", 0.01), \
             mock.patch.object(storage_main, "CAMERA_STUCK_RESTART", 0.0), \
             mock.patch.object(storage_main, "_nap_lai_tien_trinh", nap_lai), \
             mock.patch.object(storage_main, "open_capture", lambda s: _CapGia(mo=False)), \
             mock.patch.object(storage_main, "normalize_source", lambda c: c), \
             mock.patch.object(storage_main, "redis_client", mock.Mock()), \
             mock.patch.object(mac_cameras, "list_devices", return_value=[{}, {}]), \
             mock.patch.object(mac_cameras, "is_calibrated", return_value=False), \
             mock.patch.object(mac_cameras, "calibrate", do_lai):
            t = threading.Thread(target=storage_main._reconnect_loop, args=(w,), daemon=True)
            t.start()
            _t.sleep(0.01 * so_vong + 0.2)
            w.running = False
            t.join(timeout=5)
        return nap_lai, do_lai

    def test_camera_mang_tat_lau_khong_nap_lai_ca_may_ai(self):
        nap_lai, do_lai = self._chay_noi_lai("rtsp://10.0.0.9:554/stream")
        nap_lai.assert_not_called()
        do_lai.assert_not_called()      # không mở lần lượt webcam USB đang quay

    def test_webcam_ket_thi_van_nap_lai_nhu_cu(self):
        nap_lai, do_lai = self._chay_noi_lai("0")
        self.assertTrue(nap_lai.called, "lỗi AVFoundation vẫn cần tiến trình mới")
        self.assertTrue(do_lai.called, "rút webcam thì số OpenCV xê dịch, phải đo lại")

    def test_nguon_mang_co_tran_thoi_gian(self):
        goi = []
        with mock.patch.object(storage_main.cv2, "VideoCapture", lambda *a: goi.append(a)):
            storage_main.open_capture("rtsp://10.0.0.9:554/stream")
            storage_main.open_capture(0)
        self.assertEqual(len(goi[0]), 3, "nguồn mạng phải truyền tham số trần thời gian")
        self.assertIn(storage_main.cv2.CAP_PROP_READ_TIMEOUT_MSEC, goi[0][2])
        self.assertEqual(len(goi[1]), 2, "webcam mở như cũ")

    def _chay_vong_quay(self, kich_ban, mat_sau=0.2):
        import threading
        import time as _t
        w = storage_main.CameraWorker("mang", "rtsp://10.0.0.9/s", camera_name="CAM998 - thu")
        w.cap, w.running = _CapGia(kich_ban), True
        luc = []

        def noi_lai(worker):
            luc.append(_t.time())
            return None                  # dừng vòng quay

        with mock.patch.object(storage_main, "CAMERA_LOST_SECONDS", mat_sau), \
             mock.patch.object(storage_main, "_reconnect_loop", noi_lai), \
             mock.patch.object(storage_main, "detect_multi_task", lambda f, wk: (f, [])), \
             mock.patch.object(storage_main, "redis_client", mock.Mock()), \
             mock.patch.object(storage_main.static_regions, "ghi_neu_den_han", lambda *a, **k: None):
            t0 = _t.time()
            t = threading.Thread(target=storage_main.record_video, args=(w, storage_main.queue.Queue()), daemon=True)
            t.start()
            t.join(timeout=20)
            w.running = False
        return t0, luc

    def test_doc_treo_thi_bao_mat_ngay_lan_dau(self):
        # Mỗi lần đọc chờ 0,4 s rồi hụt (camera treo, hết trần đọc). Đếm đủ 25 lần
        # là 10 giây; phải báo mất ngay sau lần hụt đầu tiên.
        t0, luc = self._chay_vong_quay([(True, 0)] + [(False, 0.4)] * 30)
        self.assertEqual(len(luc), 1)
        self.assertLess(luc[0] - t0, 1.5)

    def test_mot_lan_hut_sau_khung_cham_khong_bi_coi_la_mat(self):
        # Khung tốt rồi MỘT lần hụt trả về ngay, rồi lại tốt: không được nối lại.
        kb = [(True, 0.3), (False, 0), (True, 0), (True, 0)]
        t0, luc = self._chay_vong_quay(kb, mat_sau=0.2)
        # Hết kịch bản thì toàn hụt -> lúc đó mới được báo mất, và chỉ một lần.
        self.assertEqual(len(luc), 1)
        self.assertGreater(luc[0] - t0, 0.3 + 0.2)
