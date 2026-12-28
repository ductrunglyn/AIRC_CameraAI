"""Duyệt người lạ (2/10/2026): chọn ảnh mẫu, chuyển nhãn, lời chào "Người cũ",
và giữ nhiều ảnh mặt cho người lạ."""
import os
import sys
import tempfile
import unittest
from unittest import mock

import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage import stranger_samples as ss  # noqa: E402
from modules.multi_task import stranger_registry as sr  # noqa: E402
from modules.storage import greeting  # noqa: E402
from modules.storage import person_data as pd  # noqa: E402


def _vec(seed, base=None, nhieu=0.0):
    r = np.random.default_rng(seed)
    v = r.normal(size=512).astype(np.float32) if base is None else base + nhieu * r.normal(size=512).astype(np.float32)
    return v / np.linalg.norm(v)


class TestChonMau(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.p = mock.patch.object(ss, "TEP_LUU", os.path.join(self.tmp, "m.npz"))
        self.p.start()
        ss._cache.clear()
        ss._da_nap = True

    def tearDown(self):
        self.p.stop()

    def _gia(self, bang):
        return mock.patch.object(ss, "danh_gia_url", side_effect=lambda u: bang[u])

    def test_loai_anh_nguoi_khac_va_anh_trung(self):
        a = _vec(1)
        bang = {f"a{i}": {"ok": True, "q": 0.5 + i / 100, "ly_do": "", "emb": _vec(10 + i, a, 0.06)} for i in range(8)}
        bang["trung"] = {"ok": True, "q": 0.1, "ly_do": "", "emb": bang["a7"]["emb"].copy()}
        bang["khac"] = {"ok": True, "q": 0.9, "ly_do": "", "emb": _vec(99)}  # người khác lọt vào nhãn
        bang["mo"] = {"ok": False, "q": 0.0, "ly_do": "ảnh nhoè", "emb": None}
        with self._gia(bang):
            kq = ss.chon_mau("Stranger 1", list(bang))
        urls = [x["url"] for x in kq["selected"]]
        self.assertNotIn("khac", urls, "ảnh của người khác không được vào dữ liệu huấn luyện")
        self.assertNotIn("trung", urls)
        self.assertEqual(len(urls), 8)
        self.assertEqual(urls[0], "a7", "tấm tốt nhất đứng đầu")
        self.assertTrue(kq["enough"])
        self.assertEqual(kq["rejected"].get("ảnh nhoè"), 1)

    def test_chua_du_anh(self):
        a = _vec(2)
        bang = {f"a{i}": {"ok": True, "q": 0.5, "ly_do": "", "emb": _vec(20 + i, a, 0.06)} for i in range(4)}
        with self._gia(bang):
            kq = ss.chon_mau("Stranger 2", list(bang))
        self.assertFalse(kq["enough"])
        self.assertEqual(kq["good"], 4)


class TestChuyenNhan(unittest.TestCase):
    def setUp(self):
        sr.reset()
        self.p = mock.patch.object(sr, "TEP_LUU", os.path.join(tempfile.mkdtemp(), "s.npz"))
        self.p.start()

    def tearDown(self):
        self.p.stop()

    def test_chuyen_thanh_nguoi_cu(self):
        lab = sr.nhan_dien(_vec(3))
        self.assertIsNotNone(sr.tam_cua(lab))
        sr.chuyen_thanh(lab, "Nguoi Cu 1")
        self.assertIsNone(sr.tam_cua(lab), "nhãn đã chuyển thì rời khỏi sổ người lạ")
        self.assertEqual(sr.giai_nhan(lab), "Nguoi Cu 1", "bản ghi tải lên muộn vẫn về đúng tên")
        self.assertEqual(sr.lay_cho_dong_bo(), [], "backend tự đổi lịch sử — không xếp hàng đồng bộ")


class TestChaoNguoiCu(unittest.TestCase):
    def test_khong_doc_ten_nguoi_cu(self):
        self.assertTrue(greeting.la_nguoi_cu("Nguoi Cu 12"))
        self.assertFalse(greeting.la_nguoi_cu("Nguyen Van Cu"))
        for lang in ("vi", "en"):
            cau = greeting.build_greeting({"full_name": "Nguoi Cu 3", "gender": "Other"}, lang)
            self.assertNotIn("Cu 3", cau)
            self.assertNotIn("Nguoi", cau)


class TestNhieuAnhChoNguoiLa(unittest.TestCase):
    def _chon(self, faces, cham, so_anh=3):
        da_tai = []
        with mock.patch.object(pd, "mat_day_du", return_value=(True, "")), \
                mock.patch.object(pd, "cat_khuon_mat", side_effect=lambda img, box: np.full((4, 4, 3), img, np.uint8)), \
                mock.patch.object(pd.face_quality, "cham", side_effect=cham), \
                mock.patch.object(pd, "_dung_la_mat", return_value=True), \
                mock.patch.object(pd, "upload_image", side_effect=lambda crop, folder: da_tai.append(int(crop[0, 0, 0])) or "u"):
            urls = pd.upload_face_crops(faces, so_anh=so_anh)
        return urls, da_tai

    def test_lay_anh_tot_nhat_va_cach_nhau(self):
        # Điểm cao nhất dồn ở đầu lượt — chọn thẳng theo điểm thì ra 3 khung liền
        # nhau (0, 1, 2), gần như một ảnh. Phải cách nhau ≥ 30/(2×3) = 5 khung.
        faces = [{"i": i, "image": i, "face_box": None} for i in range(30)]
        urls, da_tai = self._chon(faces, lambda img, box, kps, det: {"q": (100 - img) / 100, "nhoe": False})
        self.assertEqual(len(urls), 3)
        self.assertEqual(da_tai, [0, 5, 10])

    def test_bo_anh_nhoe_khi_con_anh_ro(self):
        # 10/11/2026: Người lạ 418 lúc 09:44 lưu một tấm nhoè hẳn. Khung nhoè có
        # điểm cao (to, chính diện) vẫn phải nhường tấm rõ.
        faces = [{"i": i, "image": i, "face_box": None} for i in range(10)]
        urls, da_tai = self._chon(faces, lambda img, box, kps, det: {"q": 1.0 if img < 8 else 0.1, "nhoe": img < 8}, so_anh=1)
        self.assertEqual(da_tai, [8])
        # Cả lượt chỉ toàn ảnh nhoè thì vẫn giữ một tấm — không mất lượt.
        urls, da_tai = self._chon(faces[:3], lambda img, box, kps, det: {"q": 0.5, "nhoe": True}, so_anh=1)
        self.assertEqual(len(urls), 1)

    def test_mac_dinh_van_mot_anh(self):
        with mock.patch.object(pd, "mat_day_du", return_value=(True, "")), \
                mock.patch.object(pd, "cat_khuon_mat", return_value=np.full((60, 60, 3), 1, np.uint8)), \
                mock.patch.object(pd, "_dung_la_mat", return_value=True), \
                mock.patch.object(pd, "upload_image", return_value="u"):
            self.assertEqual(len(pd.upload_face_crops([{"image": None, "face_box": None}] * 5)), pd.MAX_FACE_CROPS)


if __name__ == "__main__":
    unittest.main()


class TestBoPhieuVideo(unittest.TestCase):
    """Quy tắc nhận lại một lượt người lạ từ mọi khuôn mặt trong đoạn video."""

    def setUp(self):
        from modules.storage import video_audit
        self.qd = video_audit.quyet_dinh

    def test_nhieu_khung_ro_cung_mot_nguoi(self):
        # Ví dụ thật 29/9: "Người lạ 13" — 36/36 khung ra Nguyen Van Trung.
        kq = self.qd([("Nguyen Van Trung", 0.72)] * 36)
        self.assertEqual(kq["name"], "Nguyen Van Trung")

    def test_khung_mo_khong_lam_hong_ket_luan(self):
        kq = self.qd([("Trung", 0.6)] * 4 + [(None, 0.2)] * 6)
        self.assertEqual(kq["name"], "Trung", "4/10 khung rõ là đủ (≥ 1/3)")

    def test_mot_khung_le_loi_khong_du(self):
        self.assertIsNone(self.qd([("Trung", 0.45)] + [(None, 0.2)] * 9))

    def test_mo_ho_giua_hai_nguoi(self):
        self.assertIsNone(self.qd([("Trung", 0.5)] * 4 + [("Nghia", 0.5)] * 3))

    def test_chi_mot_khuon_mat(self):
        self.assertEqual(self.qd([("Trung", 0.45)])["name"], "Trung")
        self.assertIsNone(self.qd([(None, 0.3)]))
