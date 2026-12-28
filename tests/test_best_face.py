"""Chọn ảnh mặt đẹp nhất cho mail báo cáo hằng ngày (modules/storage/best_face.py)."""
import os
import sys
import unittest
from unittest import mock

import cv2
import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage import best_face as bf  # noqa: E402


def _mat(rong, seed=0):
    """Ảnh có chi tiết theo cả hai hướng, giống một khuôn mặt đeo kính."""
    r = np.random.default_rng(seed)
    nho = r.integers(0, 255, (24, 20, 3), dtype=np.uint8)
    img = cv2.resize(nho, (rong, int(rong * 1.2)), interpolation=cv2.INTER_NEAREST)
    return cv2.GaussianBlur(img, (3, 3), 0)


def _nhoe_ngang(img, k=25):
    ker = np.zeros((k, k), np.float32)
    ker[k // 2, :] = 1.0 / k
    return cv2.filter2D(img, -1, ker)


class TestBestFace(unittest.TestCase):
    def test_nhoe_chuyen_dong_bi_phat_huong(self):
        _net, huong_net = bf.do_ro(_mat(100))
        _net2, huong_nhoe = bf.do_ro(_nhoe_ngang(_mat(200)))
        self.assertGreater(huong_net, 0.6)
        self.assertLess(huong_nhoe, 0.4, "nhoè chuyển động xoá nét theo một hướng")

    def test_anh_nho_net_thang_anh_to_nhoe(self):
        # LỖI THẬT 21/10/2026: Mai Van Hiep (30/9) — tấm 190 px nhoè thắng tấm 102 px
        # nét, vì điểm q cũ thưởng cho ảnh to và coi mọi ảnh trên ngưỡng là đủ nét.
        anh = {"to_nhoe": _nhoe_ngang(_mat(200, 1)), "nho_net": _mat(100, 2)}
        q = {"to_nhoe": 0.77, "nho_net": 0.70}
        with mock.patch.object(bf, "_do_url", side_effect=lambda u: bf.do_ro(anh[u])):
            kq = bf.chon(list(anh), lambda u: {"ok": True, "q": q[u], "ly_do": ""})
        self.assertEqual(kq["url"], "nho_net")

    def test_anh_dat_luon_hon_anh_khong_dat(self):
        anh = {"dat": _mat(100, 3), "loai": _mat(100, 4)}
        dg = {"dat": {"ok": True, "q": 0.3, "ly_do": ""}, "loai": {"ok": False, "q": 0.9, "ly_do": "mặt quá nhỏ"}}
        with mock.patch.object(bf, "_do_url", side_effect=lambda u: bf.do_ro(anh[u])):
            self.assertEqual(bf.chon(list(anh), dg.get)["url"], "dat")

    def test_khong_tai_duoc_anh_thi_lay_theo_q(self):
        dg = {"a": {"ok": True, "q": 0.5, "ly_do": ""}, "b": {"ok": True, "q": 0.6, "ly_do": ""}}
        with mock.patch.object(bf, "_do_url", side_effect=OSError("mạng")):
            self.assertEqual(bf.chon(["a", "b"], dg.get)["url"], "b")
        self.assertIsNone(bf.chon([], dg.get))


if __name__ == "__main__":
    unittest.main()
