"""Tách / gộp người lạ theo liên kết trung bình và sổ người lạ giữ bộ mẫu (10/11/2026).

Lỗi gốc: "Người lạ 43" chứa 4 người vì sổ gộp TÂM cộng dồn ≥ 0,50 — tâm của nhiều
người giống ai cũng vừa vừa, nên hút thêm người (gộp dây chuyền).
"""
import os
import sys
import tempfile
import unittest
from unittest import mock

import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.multi_task import stranger_registry as sr  # noqa: E402
from modules.storage import stranger_split as sp  # noqa: E402

E = np.eye(512, dtype=np.float32)


def _v(*pairs):
    """Vector = tổ hợp các trục cơ sở, đã chuẩn hoá — cos giữa các vector tính tay được."""
    v = sum(w * E[i] for i, w in pairs)
    return v / np.linalg.norm(v)


class LienKetTrungBinh(unittest.TestCase):
    def test_khong_gop_day_chuyen(self):
        # A~B 0,78 ; B~C 0,6 ; A~C 0 — gộp tâm/dây chuyền thì cả ba về một.
        a = _v((0, 1.0))
        b = _v((0, 0.775), (1, 0.632))
        c = _v((1, 0.95), (2, 0.31))
        self.assertGreater(float(a @ b), 0.6)
        self.assertGreater(float(b @ c), 0.55)
        self.assertLess(float(a @ c), 0.05)
        cum = sp.cum_trung_binh([[a], [b], [c]], 0.5)
        self.assertEqual(len(cum), 2, "chỉ gộp một cặp, không kéo cả ba")

    def test_tach_hai_nguoi_trong_mot_nhan(self):
        p, q = E[0], E[1]
        luot = [[p, p], [q], [p], []]  # lượt 3 không có ảnh nào
        chinh, phu = sp.tach_nhan(luot)
        self.assertEqual(chinh, [0, 2, 3], "nhóm đông nhất giữ nhãn; lượt không ảnh ở lại")
        self.assertEqual(phu, [[1]])

    def test_vung_mo_ho_khong_tach(self):
        # Cùng người khác điều kiện: 0,40 — chưa đủ chắc là khác người.
        chinh, phu = sp.tach_nhan([[_v((0, 1.0))], [_v((0, 0.4), (1, 0.917))]])
        self.assertEqual(phu, [])


class SoBoMau(unittest.TestCase):
    def setUp(self):
        sr.reset()

    def tearDown(self):
        sr.reset()

    def test_nhan_lon_khong_hut_nguoi_khac(self):
        # Nhãn đã trộn 3 người p, q, r. Người s giống TÂM của nhãn ~0,5 nhưng
        # không giống ai trong đó quá 0,3 → phải ra nhãn mới.
        nhan = sr.nhan_dien(E[0])
        sr.dat_mau(nhan, [E[0], E[1], E[2]])
        s = _v((0, 0.3), (1, 0.3), (2, 0.3), (3, 0.85))
        tam = (E[0] + E[1] + E[2]) / np.sqrt(3)
        self.assertGreater(float(tam @ s), 0.5)
        self.assertNotEqual(sr.nhan_dien(s), nhan)

    def test_nhan_tron_khong_bi_chuyen_ca_khoi(self):
        class Kho:
            names = ["Pham Van Son", "Nguoi Cu 5"]
            centroids = np.stack([E[0], E[5]])
        nhan = sr.nhan_dien(E[0])
        sr.dat_mau(nhan, [E[0], E[1], E[2], E[3]])  # 1/4 là Son
        doi = sr.gom_dinh_ky(Kho())
        self.assertFalse([d for d in doi if d["kind"] == "promote"])
        don = sr.nhan_dien(E[5])
        sr.dat_mau(don, [E[5], _v((5, 0.95), (6, 0.31))])
        doi = sr.gom_dinh_ky(Kho())
        self.assertIn({"from": don, "to": "Nguoi Cu 5", "kind": "promote"}, doi)

    def test_nhan_moi_va_luu_doc(self):
        with tempfile.TemporaryDirectory() as d:
            with mock.patch.object(sr, "TEP_LUU", os.path.join(d, "s.npz")):
                a = sr.nhan_dien(E[0])
                b = sr.nhan_moi([E[1], E[1] * 0.99 + E[2] * 0.14])
                self.assertNotEqual(a, b)
                sr._ban = True
                sr.luu()
                sr.reset()
                sr._da_nap = False
                self.assertEqual(sr.nhan_dien(E[1]), b)
                self.assertEqual(sr.nhan_dien(E[0]), a)

    def test_doc_so_kieu_cu(self):
        import json
        with tempfile.TemporaryDirectory() as d:
            tep = os.path.join(d, "s.npz")
            meta = {"next_index": 8, "alias": {}, "pending": [],
                    "entries": [{"n": 7, "label": "Stranger 7", "count": 3, "first_seen": 1e9, "seen_at": 9e9}]}
            np.savez(tep, meta=np.array(json.dumps(meta)), sums=(E[4] * 3)[None, :])
            with mock.patch.object(sr, "TEP_LUU", tep):
                sr.reset()
                sr._da_nap = False
                self.assertEqual(sr.nhan_dien(E[4]), "Stranger 7")


if __name__ == "__main__":
    unittest.main()
