"""Bộ bám vết quyết định theo CHUỖI khung có chấm chất lượng (10/11/2026).

Lỗi gốc: Pham Van Son bị chốt "Người lạ 43" vì 5 khung đầu (xa, nghiêng, nhoè)
không khớp ai; Vu Thi Lieu bị chốt "Người lạ 418" và lượt 2 giây không kịp kiểm lại.
"""
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.multi_task import face_quality as fq  # noqa: E402
from modules.multi_task import face_tracker as ft  # noqa: E402
from modules.storage import person_data as pd  # noqa: E402

XAU = {"q": 0.1, "tot": False, "nhoe": False}
TOT = {"q": 0.9, "tot": True, "nhoe": False}
NHOE = {"q": 0.05, "tot": False, "nhoe": True}


def _vec(seed):
    v = np.random.default_rng(seed).normal(size=512).astype(np.float32)
    return v / np.linalg.norm(v)


class KhoGia:
    """Kho một người: khớp khi cos với vector của người đó ≥ 0,40."""

    def __init__(self, ten, v):
        self.ten, self.v = ten, v

    def match(self, e):
        s = float(np.dot(self.v, e / (np.linalg.norm(e) + 1e-10)))
        return (self.ten, s, 0.3) if s >= 0.40 else (None, s, 0.0)


class BoPhieu(unittest.TestCase):
    def setUp(self):
        self.t = ft.Track(1, (0, 0, 100, 100), None, 0.9)

    def test_khung_xau_khong_chot_nguoi_la(self):
        for _ in range(ft.MIN_UNKNOWN_VOTES + 2):
            self.t.vote(None, 0.2, quality=XAU)
        self.assertFalse(self.t.settled, "khung xấu không khớp ai thì không được tính")

    def test_du_khung_tot_thi_chot_nguoi_la(self):
        for _ in range(ft.MIN_UNKNOWN_VOTES):
            self.t.vote(None, 0.2, quality=TOT)
        self.assertEqual(self.t.state, ft.STRANGER)

    def test_luoi_do_khung_bat_ky(self):
        for _ in range(ft.MIN_UNKNOWN_ANY):
            self.t.vote(None, 0.2, quality=XAU)
        self.assertEqual(self.t.state, ft.STRANGER)

    def test_vector_dai_dien_khop_thi_chot_nguoi_quen(self):
        # Từng khung lẻ chỉ giống Son ~0,35 (dưới ngưỡng 0,40) — mỗi khung một nhiễu
        # khác nhau. Trung bình các khung thì nhiễu triệt tiêu, vượt ngưỡng.
        son = _vec(0)
        kho = KhoGia("Pham Van Son", son)
        for i in range(ft.MIN_UNKNOWN_VOTES):
            r = _vec(100 + i)
            r = r - np.dot(r, son) * son
            e = 0.35 * son + 0.937 * r / np.linalg.norm(r)   # cos với Son đúng 0,35
            ten, s, _ = kho.match(e)
            self.assertIsNone(ten)
            self.t.vote(ten, s, quality=TOT, emb=e, store=kho)
        self.assertEqual(self.t.state, ft.KNOWN)
        self.assertEqual(self.t.name, "Pham Van Son")

    def test_nguoi_la_hoa_ra_nguoi_quen(self):
        for _ in range(ft.MIN_UNKNOWN_VOTES):
            self.t.vote(None, 0.2, quality=TOT)
        self.assertEqual(self.t.state, ft.STRANGER)
        for _ in range(2):
            self.t.vote("Vu Thi Lieu", 0.62, quality=TOT)
        self.assertEqual(self.t.state, ft.KNOWN)
        self.assertEqual(self.t.label, "Vu Thi Lieu")

    def test_moi_vet_chi_dem_chot_mot_lan(self):
        ft.stats_reset()
        for _ in range(ft.MIN_UNKNOWN_VOTES + 50):
            self.t.vote(None, 0.2, quality=TOT)
        self.assertEqual(ft.STATS["settled"], 1, "người lạ đứng lâu không được đếm chốt lại")
        for _ in range(2):
            self.t.vote("Vu Thi Lieu", 0.62, quality=TOT)
        self.assertEqual(ft.STATS["settled"], 1)
        self.assertEqual(ft.STATS["stranger_to_known"], 1)

    def test_nguoi_la_kiem_lai_day(self):
        for _ in range(ft.MIN_UNKNOWN_VOTES):
            self.t.vote(None, 0.2, quality=TOT)
        self.t.frames_since_embed = ft.RECHECK_STRANGER_EVERY
        self.assertTrue(self.t.needs_embedding())

    def test_khung_nhoe_khong_vao_vector_dai_dien(self):
        self.t.vote(None, 0.2, quality=NHOE, emb=_vec(1))
        self.assertEqual(self.t.mau, [])
        self.t.vote(None, 0.2, quality=TOT, emb=_vec(2))
        self.assertEqual(len(self.t.mau), 1)


class NoiVet(unittest.TestCase):
    def test_di_nhanh_ve_phia_camera_van_mot_vet(self):
        # Như Vu Thi Lieu 09:36: mỗi khung mặt dịch ~45 px và to dần, IoU ≈ 0.
        tr = ft.FaceTracker()
        ids = set()
        for k in range(6):
            w = 55 + 6 * k
            x = 100 + 45 * k
            (t,) = tr.update([((x, 200, x + w, 200 + w), None, 0.9)])
            ids.add(t.id)
        self.assertEqual(len(ids), 1)

    def test_hai_nguoi_xa_nhau_hai_vet(self):
        tr = ft.FaceTracker()
        a, b = tr.update([((100, 100, 160, 160), None, 0.9), ((600, 100, 660, 160), None, 0.9)])
        a2, b2 = tr.update([((110, 100, 170, 160), None, 0.9), ((590, 100, 650, 160), None, 0.9)])
        self.assertEqual((a.id, b.id), (a2.id, b2.id))

    def test_khac_co_qua_nhieu_khong_noi(self):
        tr = ft.FaceTracker()
        (a,) = tr.update([((100, 100, 160, 160), None, 0.9)])
        (b,) = tr.update([((150, 100, 350, 300), None, 0.9)])
        self.assertNotEqual(a.id, b.id)


class ChatLuong(unittest.TestCase):
    def test_anh_nhoe_va_anh_ro(self):
        r = np.random.default_rng(0)
        ro = (r.random((200, 200, 3)) * 255).astype(np.uint8)
        import cv2
        nhoe = cv2.blur(ro, (25, 1))   # nhoè ngang mạnh
        kps = [(70, 80), (130, 80), (100, 110), (75, 140), (125, 140)]
        a = fq.cham(ro, (0, 0, 200, 200), kps, 0.9)
        b = fq.cham(nhoe, (0, 0, 200, 200), kps, 0.9)
        self.assertTrue(a["tot"])
        self.assertGreater(a["q"], b["q"])
        self.assertLess(b["huong"], 0.3)
        nghieng = fq.cham(ro, (0, 0, 200, 200), [(70, 80), (100, 80), (130, 110), (75, 140), (125, 140)], 0.9)
        self.assertFalse(nghieng["tot"])


class NhanCuoiCuaVet(unittest.TestCase):
    def _khung(self, ts, ten, tid):
        return {"image": None, "person_infos": [{"name": ten, "track_id": tid, "timestamp": ts,
                                                  "action": "NoAction", "face_box": None}]}

    def test_ca_vet_mang_ten_cuoi(self):
        frames = [self._khung("2026-11-10T01:55:0%dZ" % i, "Stranger 43", 7) for i in range(3)] + \
                 [self._khung("2026-11-10T01:55:0%dZ" % i, "Pham Van Son", 7) for i in range(3, 6)] + \
                 [self._khung("2026-11-10T01:55:01Z", "Stranger 50", 8)]
        kq = pd.group_unique_actions_by_person(frames)
        self.assertEqual(set(kq), {"Pham Van Son", "Stranger 50"})
        self.assertEqual(len(kq["Pham Van Son"]), 1, "một lượt, không tách đôi")

    def test_khong_doi_ten_da_chot(self):
        frames = [self._khung("2026-11-10T01:55:00Z", "A", 7), self._khung("2026-11-10T01:55:05Z", "B", 7)]
        self.assertEqual(set(pd.group_unique_actions_by_person(frames)), {"A", "B"})


if __name__ == "__main__":
    unittest.main()
