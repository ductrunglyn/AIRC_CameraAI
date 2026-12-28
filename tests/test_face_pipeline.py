"""Kiểm thử luồng nhận diện khuôn mặt: phát hiện -> bám theo -> chốt tên -> chào.

Mỗi bài ở đây tái hiện một lỗi CÓ THẬT đã gặp, không phải bài viết cho đủ:

  · Tên nhấp nháy giữa đúng tên và "Unknown" ngay khi người ta đứng yên.
  · Một người đi qua mà sinh ra cả tràng câu chào.
  · Người lạ bị chào liên tục không dứt.
  · Kho khuôn mặt chứa người đã bị xoá khỏi CSDL, hút nhãn của người thật.

Chạy:  python -m unittest discover -s tests -p 'test_face_*.py' -v
"""

import os
import sys
import unittest

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from modules.multi_task import face_identity, face_tracker  # noqa: E402


# ---------------------------------------------------------------------------
# Bám theo và bỏ phiếu — không cần model, chạy nhanh
# ---------------------------------------------------------------------------

class TestTracker(unittest.TestCase):
    """Bộ bám theo phải giữ danh tính ổn định qua các khung hình xấu."""

    def _kps(self):
        return np.zeros((5, 2), dtype=np.float32)

    def test_cung_mot_khuon_mat_giu_nguyen_ma(self):
        """Người đứng yên, khung xê dịch chút -> vẫn là một mã bám theo."""
        t = face_tracker.FaceTracker()
        first = t.update([((100, 100, 200, 200), self._kps(), 0.9)])[0]
        for dx in (2, 4, 6, 8):
            tracks = t.update([((100 + dx, 100, 200 + dx, 200), self._kps(), 0.9)])
            self.assertEqual(len(tracks), 1)
            self.assertEqual(tracks[0].id, first.id, "mã bám theo không được đổi")

    def test_hai_nguoi_hai_ma_rieng(self):
        t = face_tracker.FaceTracker()
        tracks = t.update([
            ((100, 100, 200, 200), self._kps(), 0.9),
            ((400, 100, 500, 200), self._kps(), 0.9),
        ])
        self.assertEqual(len({x.id for x in tracks}), 2)

    def test_thu_tu_tra_ve_khop_thu_tu_dau_vao(self):
        """Chỗ gọi dùng CHUNG chỉ số để lấy ảnh cắt và kết quả kiểm chất lượng.
        Trả về theo thứ tự ghép (khớp trước, mới sau) thì khi có hai người trở
        lên, đặc trưng của người này bị gán cho người kia — người A đội tên B.
        """
        t = face_tracker.FaceTracker()
        left = (100, 100, 200, 200)
        right = (400, 100, 500, 200)

        # Khung 1: chỉ có người bên PHẢI -> mã bám theo đầu tiên thuộc về họ.
        t.update([(right, self._kps(), 0.9)])
        right_id = t.tracks[0].id

        # Khung 2: người bên TRÁI xuất hiện, đứng TRƯỚC trong danh sách phát hiện.
        tracks = t.update([(left, self._kps(), 0.9), (right, self._kps(), 0.9)])
        self.assertEqual(tracks[0].box, left, "phần tử 0 phải ứng với khuôn mặt 0")
        self.assertEqual(tracks[1].box, right, "phần tử 1 phải ứng với khuôn mặt 1")
        self.assertEqual(tracks[1].id, right_id, "người cũ phải giữ nguyên mã")

    def test_mot_khung_xau_khong_lat_duoc_ket_qua_da_chot(self):
        """ĐÂY LÀ LỖI CHÍNH: tên nhấp nháy.

        Chốt tên xong rồi thì vài lần nhận nhầm lẻ tẻ không được đổi kết quả —
        phải có người khác thắng áp đảo mới đổi.
        """
        t = face_tracker.FaceTracker()
        track = t.update([((100, 100, 200, 200), self._kps(), 0.9)])[0]

        for _ in range(face_tracker.MIN_VOTES):
            track.vote("Pham Van Son", 0.8)
        self.assertEqual(track.state, face_tracker.KNOWN)
        self.assertEqual(track.name, "Pham Van Son")

        # Hai khung hình mờ cho ra kết quả rác
        track.vote(None, 0.0)
        track.vote("Ho Van Tam", 0.45)
        self.assertEqual(track.name, "Pham Van Son", "một hai khung xấu không được lật kết quả")

    def test_doi_ten_khi_that_su_la_nguoi_khac(self):
        """Hai người đi cắt qua nhau làm mã bám theo nhảy sang người khác —
        khi bằng chứng đủ áp đảo thì PHẢI đổi."""
        t = face_tracker.FaceTracker()
        track = t.update([((100, 100, 200, 200), self._kps(), 0.9)])[0]
        for _ in range(face_tracker.MIN_VOTES):
            track.vote("Pham Van Son", 0.8)

        for _ in range(face_tracker.MIN_VOTES * 2 + 1):
            track.vote("Dinh Van Binh", 0.9)
        self.assertEqual(track.name, "Dinh Van Binh")

    def test_nguoi_la_phai_chot_thanh_nguoi_la(self):
        t = face_tracker.FaceTracker()
        track = t.update([((100, 100, 200, 200), self._kps(), 0.9)])[0]
        for _ in range(face_tracker.MIN_UNKNOWN_VOTES):
            track.vote(None, 0.0)
        self.assertEqual(track.state, face_tracker.STRANGER)
        self.assertEqual(track.label, "Unknown")

    def test_chua_du_phieu_thi_chua_ket_luan(self):
        """Khung đầu tiên KHÔNG được phép hiện tên. Bộ cũ kết luận ngay từ một
        khung hình, đó là gốc rễ của tên nhấp nháy."""
        t = face_tracker.FaceTracker()
        track = t.update([((100, 100, 200, 200), self._kps(), 0.9)])[0]
        track.vote("Pham Van Son", 0.9)
        self.assertFalse(track.settled)
        self.assertEqual(track.label, "...")

    def test_mat_dau_lau_thi_bo_ma(self):
        t = face_tracker.FaceTracker()
        t.update([((100, 100, 200, 200), self._kps(), 0.9)])
        for _ in range(face_tracker.MAX_MISSES + 1):
            t.update([])
        self.assertEqual(len(t.tracks), 0)

    def test_khong_tinh_dac_trung_moi_khung_hinh(self):
        """Đã chốt rồi thì phải thưa hẳn ra, nếu không thì tốn máy vô ích."""
        t = face_tracker.FaceTracker()
        track = t.update([((100, 100, 200, 200), self._kps(), 0.9)])[0]
        for _ in range(face_tracker.MIN_VOTES):
            track.vote("Pham Van Son", 0.8)

        needed = 0
        for _ in range(30):
            t.update([((100, 100, 200, 200), self._kps(), 0.9)])
            if track.needs_embedding():
                needed += 1
                track.vote("Pham Van Son", 0.8)
        self.assertLessEqual(needed, 1, "chốt rồi mà vẫn tính đặc trưng quá dày")


# ---------------------------------------------------------------------------
# Chất lượng ảnh đầu vào
# ---------------------------------------------------------------------------

class TestFaceQuality(unittest.TestCase):
    def test_mat_qua_nho_bi_loai(self):
        img = np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)
        ok, _ = face_tracker.face_quality(img, (10, 10, 10 + face_tracker.MIN_FACE_PX - 5, 60))
        self.assertFalse(ok)

    def test_anh_mo_bi_loai(self):
        """Người đi nhanh -> ảnh nhoè -> vector rác. Thà không đoán."""
        img = np.full((480, 640, 3), 128, dtype=np.uint8)   # phẳng lì = không có nét nào
        ok, sharp = face_tracker.face_quality(img, (100, 100, 200, 200))
        self.assertFalse(ok)
        self.assertLess(sharp, face_tracker.MIN_SHARPNESS)

    def test_anh_net_duoc_nhan(self):
        img = np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)
        ok, sharp = face_tracker.face_quality(img, (100, 100, 200, 200))
        self.assertTrue(ok)
        self.assertGreater(sharp, face_tracker.MIN_SHARPNESS)


# ---------------------------------------------------------------------------
# Kho khuôn mặt và ngưỡng quyết định
# ---------------------------------------------------------------------------

class TestIdentityStore(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not os.path.exists(face_identity.BANK_PATH):
            raise unittest.SkipTest("Chưa dựng kho — chạy scripts/rebuild_face_bank.py")
        cls.store = face_identity.IdentityStore()

    def test_kho_co_nguoi(self):
        self.assertGreater(len(self.store.names), 0)

    def test_vector_trong_kho_khop_dung_chu(self):
        """Phép thử tối thiểu: mỗi ảnh đã học phải nhận ra chính chủ của nó."""
        data = np.load(face_identity.BANK_PATH, allow_pickle=True)
        emb, lab = data["embeddings"], data["labels"].astype(str)
        wrong = [(self.store.match(v)[0], want) for v, want in zip(emb, lab)
                 if self.store.match(v)[0] != want]
        self.assertEqual(wrong, [], f"{len(wrong)} vector nhận sai chủ")

    def test_vector_ngau_nhien_phai_ra_nguoi_la(self):
        """SVM cũ BUỘC phải chọn một trong các lớp đã học nên người lạ luôn bị
        gán bừa một cái tên. So cosine thì nói được 'không phải ai cả'."""
        rng = np.random.default_rng(0)
        hits = 0
        for _ in range(200):
            v = rng.normal(size=512).astype(np.float32)
            if self.store.match(v)[0] is not None:
                hits += 1
        self.assertEqual(hits, 0, f"{hits}/200 vector ngẫu nhiên bị gán tên người thật")

    def test_kho_khong_chua_nguoi_da_xoa_khoi_csdl(self):
        """Ngày 17/8: 6 trong 11 lớp là người đã bị xoá khỏi CSDL, và chúng hút
        31/55 khung hình kiểm tra. Mỗi lần như vậy phần chào hỏi tra danh bạ
        không thấy tên nên chào thành 'người lạ' — đúng triệu chứng người dùng
        báo. Kho mới chỉ dựng từ ảnh trong CSDL nên không thể tái diễn."""
        data = np.load(face_identity.BANK_PATH, allow_pickle=True)
        sources = data["sources"].astype(str)
        self.assertNotIn("legacy", set(sources.tolist()),
                         "kho không được chứa vector không truy được về ảnh gốc")


# ---------------------------------------------------------------------------
# Bộ máy ArcFace: chạy thật trên ảnh thật
# ---------------------------------------------------------------------------

class TestEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            from modules.multi_task import face_engine
            cls.engine = face_engine.get_engine()
        except Exception as e:
            raise unittest.SkipTest(f"Chưa có model: {e}")

    def test_dac_trung_da_chuan_hoa(self):
        """So sánh bằng cosine chỉ đúng khi vector đã chuẩn hoá L2."""
        img = np.random.randint(0, 255, (112, 112, 3), dtype=np.uint8)
        v = self.engine.embedder.embed([img])
        self.assertEqual(v.shape, (1, 512))
        self.assertAlmostEqual(float(np.linalg.norm(v[0])), 1.0, places=5)

    def test_can_chinh_cho_ra_dung_kich_thuoc(self):
        from modules.multi_task.face_engine import align_face
        img = np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)
        lmk = np.array([[280, 220], [360, 220], [320, 260], [290, 300], [350, 300]],
                       dtype=np.float32)
        chip = align_face(img, lmk)
        self.assertEqual(chip.shape, (112, 112, 3))

    def test_can_chinh_dua_diem_moc_ve_dung_vi_tri_chuan(self):
        """Căn chỉnh nghĩa là gì: đưa 5 điểm mốc về ĐÚNG vị trí ArcFace được học
        cùng. Đây chính là mảnh bộ cũ thiếu — nó đưa thẳng khung cắt sát vào
        FaceNet, nên mặt nghiêng cho ra vector lệch hẳn.

        Kiểm bằng hình học nên chính xác tuyệt đối, không phụ thuộc ảnh nào.
        """
        from modules.multi_task.face_engine import _umeyama, ARCFACE_DST

        lmk = np.array([[280, 220], [360, 220], [320, 260], [290, 300], [350, 300]],
                       dtype=np.float32)
        M = _umeyama(lmk, ARCFACE_DST)
        moved = (np.hstack([lmk, np.ones((5, 1), np.float32)]) @ M.T)
        # Năm điểm không tạo thành hình đồng dạng hoàn hảo với mẫu chuẩn nên còn
        # sai số dư; phép biến đổi chỉ có 4 bậc tự do (xoay, phóng, tịnh tiến).
        self.assertLess(float(np.abs(moved - ARCFACE_DST).max()), 12.0)

    def test_can_chinh_khu_duoc_goc_nghieng_cua_dau(self):
        """Cùng một khuôn mặt, nghiêng đầu 15 độ, phải cho ra CÙNG một ảnh đã
        căn chỉnh — đó là toàn bộ ý nghĩa của bước này."""
        from modules.multi_task.face_engine import _umeyama, ARCFACE_DST

        straight = np.array([[280, 220], [360, 220], [320, 260], [290, 300], [350, 300]],
                            dtype=np.float32)
        centre = tuple(float(v) for v in straight.mean(axis=0))
        R = cv2.getRotationMatrix2D(centre, 15.0, 1.0)
        tilted = (np.hstack([straight, np.ones((5, 1), np.float32)]) @ R.T).astype(np.float32)

        a = (np.hstack([straight, np.ones((5, 1), np.float32)]) @ _umeyama(straight, ARCFACE_DST).T)
        b = (np.hstack([tilted, np.ones((5, 1), np.float32)]) @ _umeyama(tilted, ARCFACE_DST).T)
        self.assertLess(float(np.abs(a - b).max()), 0.5,
                        "sau khi căn chỉnh, mặt nghiêng và mặt thẳng phải trùng nhau")


if __name__ == "__main__":
    unittest.main(verbosity=2)


class TestSoTayNguoiLa(unittest.TestCase):
    """Người lạ phải có nhãn ỔN ĐỊNH, không phải ai cũng là "Unknown".

    LỖI THẬT (26/8/2026): một người đi qua camera trong 90 giây sinh ra BA bản ghi
    "Unknown" rời rạc trên hai video — nhìn lịch sử tưởng ba người khác nhau. Vì
    mọi người không nhận ra đều mang chung một tên nên không có cách nào gộp lại.
    """

    def setUp(self):
        from modules.multi_task import stranger_registry as sr
        self.sr = sr
        sr.reset()
        self.addCleanup(sr.reset)

    def _vec(self, seed, nhieu=0.0):
        import numpy as np
        rng = np.random.default_rng(seed)
        v = rng.standard_normal(512)
        if nhieu:
            v = v + rng.standard_normal(512) * nhieu
        return v

    def test_cung_mot_nguoi_giu_nguyen_nhan(self):
        a = self._vec(1)
        n1 = self.sr.nhan_dien(a)
        n2 = self.sr.nhan_dien(self._vec(1, nhieu=0.05))
        self.assertEqual(n1, n2, "người lạ quay lại phải giữ nguyên nhãn")

    def test_hai_nguoi_la_hai_nhan_khac_nhau(self):
        n1 = self.sr.nhan_dien(self._vec(1))
        n2 = self.sr.nhan_dien(self._vec(2))
        self.assertNotEqual(n1, n2)
        self.assertEqual(self.sr.snapshot()["count"], 2)

    def test_quen_sau_khi_het_han(self):
        """Giữ lâu thì nhãn hôm nay dính vào người khác vào tuần sau."""
        import time as _t
        a = self._vec(3)
        n1 = self.sr.nhan_dien(a, bay_gio=1000.0)
        n2 = self.sr.nhan_dien(a, bay_gio=1000.0 + self.sr.TTL + 1)
        self.assertNotEqual(n1, n2, "quá hạn thì phải cấp nhãn mới")

    def test_khong_phinh_qua_gioi_han(self):
        for i in range(self.sr.MAX_ENTRIES + 10):
            self.sr.nhan_dien(self._vec(100 + i))
        self.assertLessEqual(self.sr.snapshot()["count"], self.sr.MAX_ENTRIES)

    def test_nguong_chat_hon_nhan_dien_thuong(self):
        """Gộp nhầm hai người lạ làm hỏng lịch sử mà không ai phát hiện được;
        tách nhầm một người chỉ làm danh sách dài thêm một dòng."""
        from modules.multi_task import face_identity
        self.assertGreater(self.sr.SIMILARITY, face_identity.MATCH_THRESHOLD)

    def test_khong_co_dac_trung_thi_khong_cap_nhan(self):
        self.assertIsNone(self.sr.nhan_dien(None))


class TestGomNguoiLa(unittest.TestCase):
    """Sổ người lạ lâu dài: nhãn không dùng lại, tự gộp nhãn trùng người, và chuyển
    sang người quen khi họ được ghi danh.

    LỖI THẬT (1/10/2026): 301 bản ghi người lạ mang 205 nhãn, thực ra chỉ ~31
    người; một nhân viên trực gian hàng chiếm 168 bản ghi dưới 60 nhãn khác nhau.
    Nhãn chỉ sống 15 phút và đánh số lại từ 1 sau mỗi lần khởi động lại máy AI.
    """

    def setUp(self):
        import tempfile
        from modules.multi_task import stranger_registry as sr
        self.sr = sr
        sr.reset()
        self.addCleanup(sr.reset)
        tmp = tempfile.mkdtemp()
        cu = sr.TEP_LUU
        sr.TEP_LUU = os.path.join(tmp, "nguoi_la.npz")
        self.addCleanup(setattr, sr, "TEP_LUU", cu)

    def _goc(self, seed):
        import numpy as np
        v = np.random.default_rng(seed).standard_normal(512)
        return v / np.linalg.norm(v)

    def _gan(self, goc, seed, cos):
        """Vector có cosine đúng bằng `cos` với `goc`."""
        import numpy as np
        r = np.random.default_rng(seed).standard_normal(512)
        r -= (r @ goc) * goc
        r /= np.linalg.norm(r)
        return cos * goc + np.sqrt(1 - cos * cos) * r

    def test_gop_hai_nhan_cung_mot_nguoi_giu_nhan_cu(self):
        """Hai góc mặt khác hẳn nhau -> lúc đầu hai nhãn; khi mẫu tích đủ thì gộp,
        và giữ nhãn CŨ hơn để lịch sử không đổi số giữa chừng."""
        g = self._goc(1)
        a = self._gan(g, 2, 0.72)
        b = self._gan(g, 3, 0.72)        # a·b ≈ 0.52 → gộp được, nhưng
        b = 0.9 * b + 0.1 * self._goc(9)  # kéo lệch để lần đầu chưa nhận ra nhau
        n1 = self.sr.nhan_dien(a)
        n2 = self.sr.nhan_dien(b)
        if n1 == n2:
            self.skipTest("hai mẫu đã nhận ra nhau ngay — không còn gì để gộp")
        for i in range(6):   # thêm mẫu chính diện cho cả hai nhãn
            self.sr.bo_sung(n1, self._gan(g, 10 + i, 0.8))
            self.sr.bo_sung(n2, self._gan(g, 20 + i, 0.8))
        doi = self.sr.gom_dinh_ky()
        self.assertEqual(doi, [{"from": n2, "to": n1, "kind": "merge"}])
        self.assertEqual(self.sr.giai_nhan(n2), n1, "bản ghi tải lên muộn mang nhãn cũ phải đổi theo")
        self.assertEqual(self.sr.snapshot()["count"], 1)

    def test_khong_gop_hai_nguoi_khac_nhau(self):
        for i in range(5):
            self.sr.nhan_dien(self._goc(100 + i))
        self.assertEqual(self.sr.gom_dinh_ky(), [])
        self.assertEqual(self.sr.snapshot()["count"], 5)

    def test_chuyen_sang_nguoi_quen_khi_vua_ghi_danh(self):
        import numpy as np
        g = self._goc(7)
        nhan = self.sr.nhan_dien(self._gan(g, 8, 0.8))

        class Kho:
            names = ["Ly Van Khanh", "Pham Van Son"]
            centroids = np.stack([g, self._goc(50)])

        doi = self.sr.gom_dinh_ky(Kho())
        self.assertEqual(doi, [{"from": nhan, "to": "Ly Van Khanh", "kind": "promote"}])
        self.assertEqual(self.sr.giai_nhan(nhan), "Ly Van Khanh")
        self.assertEqual(self.sr.snapshot()["count"], 0)

    def test_giong_nguoi_quen_lung_chung_thi_khong_chuyen(self):
        import numpy as np
        nhan = self.sr.nhan_dien(self._goc(30))

        class Kho:
            names = ["A"]
            centroids = np.stack([self._gan(self._goc(30), 31, 0.45)])

        self.assertEqual(self.sr.gom_dinh_ky(Kho()), [])
        self.assertEqual(self.sr.giai_nhan(nhan), nhan)

    def test_luu_va_doc_lai_khong_dung_lai_nhan(self):
        """Khởi động lại máy AI: nhãn cũ vẫn nhận ra được, nhãn mới không trùng số."""
        g = self._goc(40)
        n1 = self.sr.nhan_dien(g)
        n2 = self.sr.nhan_dien(self._goc(41))
        self.sr.gom_dinh_ky()
        self.assertTrue(self.sr.luu())

        self.sr.reset()
        self.sr._da_nap = False          # như một tiến trình mới
        self.assertEqual(self.sr.nhan_dien(self._gan(g, 42, 0.8)), n1)
        n3 = self.sr.nhan_dien(self._goc(43))
        self.assertNotIn(n3, (n1, n2))

    def test_reset_khong_dong_toi_tep(self):
        self.sr.nhan_dien(self._goc(60))
        self.sr.reset()
        self.assertFalse(os.path.exists(self.sr.TEP_LUU))

    def test_hang_cho_dong_bo(self):
        import numpy as np
        nhan = self.sr.nhan_dien(self._goc(70))

        class Kho:
            names = ["X"]
            centroids = np.stack([self._goc(70)])

        self.sr.gom_dinh_ky(Kho())
        cho = self.sr.lay_cho_dong_bo()
        self.assertEqual(cho, [{"from": nhan, "to": "X", "kind": "promote"}])
        self.sr.da_dong_bo(len(cho))
        self.assertEqual(self.sr.lay_cho_dong_bo(), [])


# ---------------------------------------------------------------------------
# Tách khuôn mặt từ video nộp lên
# ---------------------------------------------------------------------------

class TestTachMatTuVideo(unittest.TestCase):
    """Tải video lên để huấn luyện phải chạy được NHIỀU LẦN, không chỉ lần đầu.

    Lỗi thật ngày 27/8/2026: người dùng tải một file .mp4 lên và nhận 422 "Không
    xử lý được video", nên tưởng hệ thống không nhận định dạng mp4. Thực ra
    `_detect_faces` nhập `resolve_torch_device` bên trong nhánh `if _yolo is
    None`, khiến Python coi tên đó là biến cục bộ của cả hàm. Lần gọi đầu chạy
    được, mọi lần sau nhánh bị bỏ qua nên dòng predict đụng biến chưa gán và ném
    UnboundLocalError.
    """

    def test_goi_hai_lan_khong_ubound_local(self):
        from modules.storage import face_capture

        class _Box:
            cls = [0]
            xyxy = [np.array([10, 10, 90, 90])]

        class _Det:
            names = {0: "face"}
            boxes = [_Box()]

        class _YoloGia:
            def __init__(self):
                self.so_lan = 0

            def predict(self, frame, **kwargs):
                self.so_lan += 1
                return [_Det()]

        goc_yolo, goc_tb = face_capture._yolo, face_capture._thiet_bi
        try:
            gia = _YoloGia()
            # Đặt sẵn model để bỏ qua nhánh nạp — đúng trạng thái của lần gọi THỨ HAI.
            face_capture._yolo = gia
            face_capture._thiet_bi = "cpu"
            khung = np.zeros((120, 120, 3), dtype=np.uint8)

            for lan in (1, 2, 3):
                boxes = face_capture._detect_faces(khung)
                self.assertEqual(boxes, [(10, 10, 90, 90)], f"lần gọi thứ {lan}")
            self.assertEqual(gia.so_lan, 3)
        finally:
            face_capture._yolo, face_capture._thiet_bi = goc_yolo, goc_tb


class TestTenHamTinhDacTrung(unittest.TestCase):
    """Chỗ gọi hàm tính đặc trưng phải trỏ đúng tên CÓ THẬT.

    Lỗi thật ngày 27/8/2026: `extract_faces` gọi `face_training._embed(face)`.
    Tên đó là di sản thời FaceNet và đã biến mất trong đợt chuyển sang ArcFace.
    Mỗi khuôn mặt ném AttributeError, mà vòng lặp bọc trong `except Exception:
    continue` nên nuốt sạch — MỌI video tải lên đều báo "không tìm thấy khuôn
    mặt nào", kể cả video quay rõ mặt.
    """

    def test_ham_tinh_dac_trung_ton_tai(self):
        from modules.storage import face_training
        self.assertTrue(hasattr(face_training, "embed_image"),
                        "face_capture gọi face_training.embed_image")
        self.assertFalse(hasattr(face_training, "_embed"),
                         "_embed đã bị bỏ; đừng gọi lại tên này")

    def test_loi_tinh_dac_trung_khong_bi_nuot_im_lang(self):
        """Hỏng thì phải NÓI RA, không được lặng lẽ trả về 0 khuôn mặt."""
        import io
        import contextlib
        import tempfile
        from unittest import mock
        from modules.storage import face_capture

        # Dựng một video giả 10 khung để extract_faces có cái mà đọc.
        duong = tempfile.mktemp(suffix=".mp4")
        w = cv2.VideoWriter(duong, cv2.VideoWriter_fourcc(*"mp4v"), 10, (320, 240))
        for _ in range(10):
            w.write(np.random.randint(0, 255, (240, 320, 3), dtype=np.uint8))
        w.release()

        with mock.patch.object(face_capture, "_detect_faces", return_value=[(50, 50, 200, 200)]), \
             mock.patch.object(face_capture.face_training, "embed_image",
                               side_effect=AttributeError("tên hàm sai")):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                kept = face_capture.extract_faces(duong)
            ra = buf.getvalue()

        os.unlink(duong)
        self.assertEqual(kept, [])
        self.assertIn("Không tính được đặc trưng", ra,
                      "lỗi tính đặc trưng phải hiện trong nhật ký, không được im lặng")
        self.assertIn("không tính được đặc trưng", ra,
                      "dòng tổng kết phải nói rõ đã loại vì lý do gì")


class TestChiGiuMatCuaNguoiCanThem(unittest.TestCase):
    """Tách mặt từ video chỉ được giữ mặt của ĐÚNG người đang được thêm.

    Lỗi thật ngày 29/9/2026: một lượt quay cho Phan Van Nghia có Do Thi Chung và
    Nguyen Van Trung đứng trong khung hình. Bản cũ giữ mọi mặt YOLO thấy, nên cả 6
    ảnh vào bộ ảnh của Nghia đều là mặt hai người kia — không có Nghia lần nào.
    Chung và Trung lại xuất hiện NGANG NHAU, nên chỉ "giữ người đông nhất" vẫn
    gán nhầm; phải đối chiếu thêm với kho.

    Vector giả lập: mỗi người là một hướng ngẫu nhiên trong 512 chiều (các hướng
    ngẫu nhiên gần như vuông góc nhau), mỗi mặt là hướng đó cộng nhiễu — giống cấu
    trúc đo được trên video thật: cùng người 0,5–0,9, khác người ~0,1–0,2.
    """

    rng = np.random.default_rng(29)

    def _nguoi(self):
        v = self.rng.normal(size=512)
        return v / np.linalg.norm(v)

    def _mat(self, nguoi, so):
        noise = self.rng.normal(size=(so, 512)) / np.sqrt(512)
        return nguoi + 0.9 * noise

    class _Kho:
        """Giống IdentityStore.match: cosine với tâm, dưới 0,4 là không biết."""

        def __init__(self, **nguoi):
            self.names = list(nguoi)
            self.tam = np.stack(list(nguoi.values())) if nguoi else np.empty((0, 512))

        def match(self, v):
            v = v / np.linalg.norm(v)
            if not self.names:
                return None, 0.0, 0.0
            s = self.tam @ v
            i = int(np.argmax(s))
            return (self.names[i] if s[i] >= 0.4 else None), float(s[i]), 0.0

    def setUp(self):
        from modules.storage import face_capture
        self.fc = face_capture
        self.nghia, self.chung, self.trung, self.moi, self.la = (self._nguoi() for _ in range(5))
        self.kho = self._Kho(**{"Phan Van Nghia": self.nghia, "Do Thi Chung": self.chung,
                                "Nguyen Van Trung": self.trung})

    def _chon(self, phan, ten):
        V = np.vstack([p for p, _ in phan])
        nhan = np.concatenate([[n] * len(p) for p, n in phan])
        return set(nhan[self.fc.chon_nguoi_can_them(V, ten, self.kho)].tolist())

    def test_video_chi_co_nguoi_khac_bi_tu_choi(self):
        """Đúng ca 29/9: hai người quen ngang nhau, không có người cần thêm."""
        phan = [(self._mat(self.chung, 6), "Chung"), (self._mat(self.trung, 6), "Trung")]
        with self.assertRaises(self.fc.VideoBiTuChoi):
            self._chon(phan, "Phan Van Nghia")
        with self.assertRaises(self.fc.VideoBiTuChoi):
            self._chon(phan, None)  # người mới cũng không được nhận mặt người quen

    def test_nguoi_da_co_trong_kho_lay_dung_cum_cua_ho(self):
        phan = [(self._mat(self.nghia, 20), "Nghia"), (self._mat(self.chung, 30), "Chung")]
        self.assertEqual(self._chon(phan, "Phan Van Nghia"), {"Nghia"})

    def test_nguoi_moi_bo_nguoi_quen_di_ngang_du_nguoi_quen_dong_hon(self):
        phan = [(self._mat(self.moi, 15), "Moi"), (self._mat(self.chung, 40), "Chung")]
        self.assertEqual(self._chon(phan, "Nguoi Moi"), {"Moi"})

    def test_nguoi_moi_bo_nguoi_la_thoang_qua(self):
        phan = [(self._mat(self.moi, 40), "Moi"), (self._mat(self.la, 6), "La")]
        self.assertEqual(self._chon(phan, "Nguoi Moi"), {"Moi"})

    def test_hai_nguoi_la_ngang_nhau_thi_khong_doan(self):
        phan = [(self._mat(self.moi, 30), "Moi"), (self._mat(self.la, 25), "La")]
        with self.assertRaises(self.fc.VideoBiTuChoi):
            self._chon(phan, "Nguoi Moi")



class TestKhungDocGiua(unittest.TestCase):
    """Quay người mới chỉ lấy dải dọc 9:16 ở giữa khung hình.

    Khung ngang 16:9 thì người đứng cạnh, ngang hàng với người được thêm, lọt vào
    video với khuôn mặt to bằng nhau — không phân biệt được ai là người cần thêm.
    Cắt dải giữa thì người đứng cạnh không bao giờ vào video.
    """

    def test_dai_giua_dung_ti_le_va_can_giua(self):
        from modules.storage.face_capture import dai_doc_giua
        x0, rong = dai_doc_giua(1280, 720)
        self.assertAlmostEqual(rong / 720, 9 / 16, delta=0.01)
        self.assertLessEqual(abs((x0 + rong / 2) - 640), 2, "dải phải nằm giữa khung")

    def test_be_ngang_luon_chan(self):
        """720 x 9/16 = 405 — bộ mã hoá YUV 4:2:0 không nhận bề ngang lẻ."""
        from modules.storage.face_capture import dai_doc_giua
        for w, h in [(1280, 720), (1920, 1080), (640, 480), (1366, 768)]:
            x0, rong = dai_doc_giua(w, h)
            self.assertEqual(rong % 2, 0, (w, h))
            self.assertEqual(x0 % 2, 0, (w, h))

    def test_khung_da_doc_thi_giu_nguyen(self):
        from modules.storage.face_capture import dai_doc_giua
        self.assertEqual(dai_doc_giua(720, 1280), (0, 720))
