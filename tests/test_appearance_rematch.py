"""Nhận diện lại từng lượt người lạ (10/11/2026) — số liệu lấy từ lượt thật."""
import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage.appearance_rematch import anh_tot, quyet_dinh_luot  # noqa: E402


class QuyetDinhLuot(unittest.TestCase):
    def test_ba_anh_ro_cung_mot_nguoi(self):
        # Người lạ 43, 10/11 08:55 — thật ra là Pham Van Son.
        m = quyet_dinh_luot([("Son", 0.62, True), ("Son", 0.61, True), ("Son", 0.58, True)])
        self.assertEqual(m["name"], "Son")
        self.assertEqual(m["votes"], 3)

    def test_mot_anh_ro_khop_manh_la_du(self):
        # Người lạ 418, 10/11 09:36 — lượt 2 giây, 1 ảnh, Vu Thi Lieu 0,54.
        self.assertEqual(quyet_dinh_luot([("Vu Thi Lieu", 0.54, True)])["name"], "Vu Thi Lieu")

    def test_mot_anh_khop_yeu_chua_du(self):
        self.assertIsNone(quyet_dinh_luot([("Vu Thi Lieu", 0.42, True), (None, 0.38, True), (None, 0.26, True)]))
        self.assertIsNone(quyet_dinh_luot([(None, 0.37, True), (None, 0.37, True), ("Cao Van Hiep", 0.42, True)]))

    def test_anh_nhoe_khong_bo_phieu(self):
        self.assertIsNone(quyet_dinh_luot([("Vu Thi Lieu", 0.54, False)]))
        # Ảnh nhoè không khớp ai cũng không kéo tỉ lệ xuống.
        m = quyet_dinh_luot([("A", 0.55, True)] + [(None, 0.2, False)] * 5)
        self.assertEqual(m["name"], "A")

    def test_hai_nguoi_sat_nhau_thi_bo(self):
        self.assertIsNone(quyet_dinh_luot([("A", 0.55, True), ("B", 0.52, True)]))
        self.assertEqual(quyet_dinh_luot([("A", 0.6, True)] * 3 + [("B", 0.42, True)])["name"], "A")

    def test_qua_it_anh_khop_so_voi_anh_tot(self):
        self.assertIsNone(quyet_dinh_luot([("A", 0.55, True)] + [(None, 0.3, True)] * 4))

    def test_do_nhoe(self):
        self.assertFalse(anh_tot(208, 0.31))   # 418 lúc 09:44, nhoè hẳn
        self.assertTrue(anh_tot(432, 0.80))    # nhỏ mà rõ
        self.assertTrue(anh_tot(3708, 0.23))   # rõ, dải đèn nền làm lệch hướng
        self.assertFalse(anh_tot(500, 0.30))
        self.assertTrue(anh_tot(None, None))


if __name__ == "__main__":
    unittest.main()
