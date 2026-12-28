"""Kiểm thử việc CẮM THÊM camera trong lúc máy chủ đang chạy.

LỖI THẬT (18/8/2026): người dùng rút camera ra cắm lại, không camera nào lên.
Máy chủ AI báo chỉ thấy 2 thiết bị và đọc mã định danh của CỔNG USB CŨ, trong khi
`system_profiler` và một tiến trình python mới tinh đều thấy đủ 3.

Hai nguyên nhân tách bạch, cần hai cách chữa khác nhau:

1. Sổ đăng ký thiết bị của AVFoundation chỉ đổi khi tiến trình xử lý thông báo
   cắm/rút, mà thông báo chỉ được giao khi có vòng lặp sự kiện chạy. uvicorn không
   có, nên sổ ĐÓNG BĂNG ở lúc khởi động. Chữa: quay vòng lặp một nhịp trước khi
   liệt kê.
2. Cắm thêm hay đổi cổng làm XÊ DỊCH số của OpenCV cho mọi máy, nên bảng đo cũ
   thành sai cho cả những camera đang chạy. Chữa: luồng canh gác phát hiện chữ ký
   thiết bị đổi thì dừng hết, đo lại, rồi bật lại.

Chạy:  python -m unittest discover -s tests -p 'test_camera_hotplug.py' -v
"""

import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage import main as storage_main
from modules.storage import mac_cameras


class TestBomVongLapSuKien(unittest.TestCase):
    """Phải quay vòng lặp sự kiện thì mới thấy camera vừa cắm."""

    def test_liet_ke_co_bom_vong_lap(self):
        """Bỏ bước này thì danh sách thiết bị đứng yên từ lúc khởi động."""
        if sys.platform != "darwin":
            self.skipTest("chỉ có nghĩa trên macOS")
        try:
            import AVFoundation  # noqa: F401
        except ImportError:
            self.skipTest("chưa cài pyobjc")

        with mock.patch.object(mac_cameras, "_bom_vong_lap_su_kien") as bom:
            mac_cameras._from_avfoundation()
        bom.assert_called_once()

    def test_bom_vong_lap_khong_nem_loi_khi_thieu_thu_vien(self):
        """Thiếu CoreFoundation thì bỏ qua, không được làm chết việc liệt kê."""
        with mock.patch.dict(sys.modules, {"CoreFoundation": None}):
            mac_cameras._bom_vong_lap_su_kien()   # không được ném


class TestDoLaiKhiDoiThietBi(unittest.TestCase):
    """Chữ ký thiết bị đổi thì phải dừng hết rồi đo lại."""

    def setUp(self):
        storage_main._workers.clear()
        self.addCleanup(storage_main._workers.clear)

    def _thiet_bi(self, n=3):
        return [
            {"name": f"cam{i}", "unique_id": f"uid{i}", "builtin": i == 0,
             "max_width": 1920, "max_height": 1080}
            for i in range(n)
        ]

    def test_da_do_du_thi_khong_lam_gi(self):
        """Không được dừng camera đang chạy chỉ vì luồng canh gác chạy một vòng."""
        with mock.patch.object(sys, "platform", "darwin"), \
             mock.patch.object(mac_cameras, "list_devices", return_value=self._thiet_bi()), \
             mock.patch.object(mac_cameras, "is_calibrated", return_value=True), \
             mock.patch.object(storage_main, "stop_recording") as dung, \
             mock.patch.object(mac_cameras, "calibrate") as do:
            ket_qua = storage_main._do_lai_so_do_neu_doi_thiet_bi()

        self.assertFalse(ket_qua)
        dung.assert_not_called()
        do.assert_not_called()

    def test_chu_ky_doi_thi_dung_het_roi_moi_do(self):
        """Đo trong lúc camera đang quay sẽ đo hụt — thiết bị đang bận."""
        thu_tu = []
        w = storage_main.CameraWorker("1", "0", camera_name="CAM001 - thu")
        storage_main._workers[w.camera_id] = w

        with mock.patch.object(sys, "platform", "darwin"), \
             mock.patch.object(mac_cameras, "list_devices", return_value=self._thiet_bi()), \
             mock.patch.object(mac_cameras, "is_calibrated", return_value=False), \
             mock.patch.object(storage_main, "stop_recording",
                               side_effect=lambda *a, **k: thu_tu.append("dung")), \
             mock.patch.object(mac_cameras, "calibrate",
                               side_effect=lambda *a, **k: thu_tu.append("do") or {"status": "ok"}), \
             mock.patch.object(storage_main.time, "sleep"):
            ket_qua = storage_main._do_lai_so_do_neu_doi_thiet_bi()

        self.assertTrue(ket_qua)
        self.assertEqual(thu_tu, ["dung", "do"], "phải dừng TRƯỚC khi đo")

    def test_khong_co_thiet_bi_nao_thi_khong_do(self):
        """Rút sạch camera ra không phải là lý do để đi đo."""
        with mock.patch.object(sys, "platform", "darwin"), \
             mock.patch.object(mac_cameras, "list_devices", return_value=[]), \
             mock.patch.object(mac_cameras, "is_calibrated", return_value=False), \
             mock.patch.object(mac_cameras, "calibrate") as do:
            self.assertFalse(storage_main._do_lai_so_do_neu_doi_thiet_bi())
        do.assert_not_called()

    def test_khong_phai_mac_thi_bo_qua(self):
        with mock.patch.object(sys, "platform", "linux"), \
             mock.patch.object(mac_cameras, "list_devices") as liet_ke:
            self.assertFalse(storage_main._do_lai_so_do_neu_doi_thiet_bi())
        liet_ke.assert_not_called()

    def test_loi_khi_do_khong_lam_chet_luong_canh_gac(self):
        """Luồng canh gác chết là mọi camera kẹt luôn tới khi có người để ý."""
        storage_main._workers.clear()
        with mock.patch.object(sys, "platform", "darwin"), \
             mock.patch.object(mac_cameras, "list_devices", return_value=self._thiet_bi()), \
             mock.patch.object(mac_cameras, "is_calibrated", return_value=False), \
             mock.patch.object(mac_cameras, "calibrate", side_effect=RuntimeError("thiết bị bận")):
            self.assertTrue(storage_main._do_lai_so_do_neu_doi_thiet_bi())


if __name__ == "__main__":
    unittest.main()


class TestNapLaiKhiOpenCVHong(unittest.TestCase):
    """Thiết bị đã cắm lại mà OpenCV vẫn không mở nổi thì phải nạp lại tiến trình.

    ĐO ĐƯỢC (18/8/2026): phép thử rút/cắm có đối chứng cho thấy danh sách thiết bị
    KHÔNG đóng băng — cả bốn cách liệt kê đều bắt đúng lúc rút và lúc cắm lại. Cái
    hỏng là `cv2.VideoCapture` trong tiến trình đã chạy lâu. Chờ thêm không bao giờ
    xong; chỉ tiến trình mới mới mở được.
    """

    def setUp(self):
        storage_main._lan_nap_lai_cuoi = 0.0
        self.addCleanup(setattr, storage_main, "_lan_nap_lai_cuoi", 0.0)

    def _worker(self):
        return storage_main.CameraWorker("1", "0", camera_name="CAM003 - thu")

    def test_nap_lai_bang_os_exit_chu_khong_phai_sys_exit(self):
        """sys.exit trong luồng phụ chỉ ném ngoại lệ rồi bị uvicorn nuốt."""
        with mock.patch.object(storage_main, "stop_recording"), \
             mock.patch("os._exit") as thoat:
            storage_main._nap_lai_tien_trinh(self._worker())
        thoat.assert_called_once_with(17)

    def test_dung_camera_truoc_khi_thoat(self):
        """Thoát thẳng sẽ bỏ dở đoạn video đang quay và không nhả thiết bị."""
        thu_tu = []
        with mock.patch.object(storage_main, "stop_recording",
                               side_effect=lambda *a, **k: thu_tu.append("dung")), \
             mock.patch("os._exit", side_effect=lambda c: thu_tu.append("thoat")):
            storage_main._nap_lai_tien_trinh(self._worker())
        self.assertEqual(thu_tu, ["dung", "thoat"])

    def test_khong_nap_lai_hai_lan_lien_tiep(self):
        """Một camera hỏng vĩnh viễn không được biến máy chủ thành vòng nạp lại."""
        with mock.patch.object(storage_main, "stop_recording"), \
             mock.patch("os._exit") as thoat:
            storage_main._nap_lai_tien_trinh(self._worker())
            ket_qua = storage_main._nap_lai_tien_trinh(self._worker())
        self.assertEqual(thoat.call_count, 1, "lần thứ hai phải bị chặn bởi thời gian nghỉ")
        self.assertFalse(ket_qua)

    def test_het_thoi_gian_nghi_thi_nap_lai_duoc(self):
        with mock.patch.object(storage_main, "stop_recording"), \
             mock.patch("os._exit") as thoat:
            storage_main._nap_lai_tien_trinh(self._worker())
            storage_main._lan_nap_lai_cuoi -= (storage_main.RESTART_COOLDOWN + 1)
            storage_main._nap_lai_tien_trinh(self._worker())
        self.assertEqual(thoat.call_count, 2)
