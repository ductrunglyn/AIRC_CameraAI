"""Kiểm thử quy tắc GỘP LỜI CHÀO khi nhiều camera cùng nhận ra nhiều người.

Mỗi bài ở đây tương ứng một tình huống thật đã được đặt ra: ba camera nhận ra ba
người khác nhau trong cùng một khoảnh khắc, một camera nhận ra hai người quen,
lẫn lộn người quen với người lạ, và trường hợp nhiều người lạ cùng lúc.

Chạy:  python -m unittest tests.test_greeting_batch -v
"""

import datetime
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage import greeting


NGUOI = {
    "nguyen van trung": {"full_name": "Nguyen Van Trung", "gender": "male", "position": "Staff", "person_code": "PER001"},
    "nguyen minh tu": {"full_name": "Nguyen Minh Tu", "gender": "male", "position": "Staff", "person_code": "PER002"},
    "le thi lan": {"full_name": "Le Thi Lan", "gender": "female", "position": "Director", "person_code": "PER003"},
    "tran van son": {"full_name": "Tran Van Son", "gender": "male", "position": "Intern", "person_code": "PER004"},
}


class GreetingTestBase(unittest.TestCase):
    """Cô lập hoàn toàn: không gọi backend, không tổng hợp giọng, không phát loa."""

    def setUp(self):
        greeting._directory = dict(NGUOI)
        greeting._directory_at = float("inf")
        greeting._last_greeted.clear()
        greeting._seen_tracks.clear()
        greeting._groups.clear()
        greeting._last_spoken_at = 0.0
        greeting._history.clear()

        # Sổ gặp là tệp thật của hệ thống đang chạy — bài kiểm thử phải ghi chỗ khác.
        tam = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tam, True)
        greeting._so_gap = {}
        self.addCleanup(setattr, greeting, "_so_gap", None)

        self.spoken = []
        patches = [
            mock.patch.object(greeting, "_synthesize", lambda text, lang: None),
            mock.patch.object(greeting, "_play_local", lambda path: None),
            mock.patch.object(greeting, "SPEAK_LOCAL", False),
            mock.patch.object(greeting, "_SO_GAP_PATH", os.path.join(tam, "so-gap.json")),
            mock.patch.object(greeting, "MIN_GAP_BETWEEN_GREETINGS", 0.0),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)


class TestGopNhieuNguoi(GreetingTestBase):
    """Ba camera nhận ra ba người khác nhau -> MỘT câu chào, không phải ba."""

    def test_ba_nguoi_ra_dung_mot_cau_va_du_ten(self):
        event = greeting._handle_batch(["nguyen van trung", "nguyen minh tu", "tran van son"])
        self.assertIsNotNone(event)
        text = event["text"]
        for ten in ("Trung", "Tu", "Son"):
            self.assertIn(ten, text, f"thiếu {ten} trong: {text}")
        # Một sự kiện duy nhất trong lịch sử = một lần phát tiếng.
        self.assertEqual(len(greeting._history), 1)
        self.assertEqual(len(event["people"]), 3)

    def test_mot_nguoi_dung_mau_cau_rieng_le(self):
        event = greeting._handle_batch(["nguyen van trung"])
        self.assertIn("Trung", event["text"])
        # Mẫu riêng lẻ xưng hô trực tiếp, không dùng "mọi người".
        self.assertNotIn("mọi người", event["text"])
        self.assertEqual(event["person_code"], "PER001")


class TestNguoiQuenVaNguoiLa(GreetingTestBase):
    """Lẫn người quen với người lạ trong cùng một lượt."""

    def test_co_nguoi_quen_thi_bo_qua_nguoi_la(self):
        event = greeting._handle_batch(["__unknown__", "nguyen van trung"])
        self.assertIn("Trung", event["text"])
        self.assertTrue(event["known"])
        self.assertEqual(len(greeting._history), 1, "không được chào thêm câu cho người lạ")

    def test_toan_nguoi_la_thi_chao_chung_dung_mot_lan(self):
        # Nhiều người lạ cùng lúc vẫn gom về một khoá duy nhất -> một câu.
        event = greeting._handle_batch(["__unknown__", "__unknown__", "__unknown__"])
        self.assertIsNotNone(event)
        self.assertFalse(event["known"])
        self.assertEqual(len(greeting._history), 1)

    def test_vua_chao_dich_danh_thi_khong_chao_chung_ngay_sau(self):
        greeting._handle_batch(["nguyen van trung"])
        sau = greeting._handle_batch(["__unknown__"])
        self.assertIsNone(sau, "chào chung ngay sau khi gọi tên thường là cùng một người")


class TestKhongBoSot(GreetingTestBase):
    """Điều quan trọng nhất: không ai trong CSDL bị bỏ qua im lặng."""

    def test_nguoi_dang_trong_thoi_gian_nghi_khong_chan_nguoi_khac(self):
        # Trung vừa được chào xong.
        greeting._handle_batch(["nguyen van trung"])
        # Lượt sau có cả Trung (đang nghỉ) lẫn Lan (chưa chào bao giờ).
        event = greeting._handle_batch(["nguyen van trung", "le thi lan"])
        self.assertIsNotNone(event, "Lan phải được chào dù Trung đang trong thời gian nghỉ")
        self.assertIn("Lan", event["text"])
        self.assertNotIn("Trung", event["text"])

    def test_dong_nguoi_thi_doc_bot_ten_nhung_van_ghi_du(self):
        nhieu = list(NGUOI.values()) * 3           # 12 người
        cau = greeting.build_group_greeting(nhieu, "vi")
        self.assertIn("người nữa", cau, "phải nói rõ còn bao nhiêu người chưa đọc tên")
        # Không được sinh ra "và và" khi ghép câu đuôi.
        self.assertNotIn("và và", cau)

    def test_hai_camera_trung_ma_bam_vet_van_la_hai_nguoi(self):
        """LỖI THẬT: mỗi camera có bộ bám vết riêng, cùng đánh số từ đầu. Không gắn
        mã camera vào thì người thứ hai bị coi là 'đã chào rồi' và biến mất."""
        a = [{"track_id": 1, "name": "Nguyen Van Trung", "known": True}]
        b = [{"track_id": 1, "name": "Le Thi Lan", "known": True}]
        with mock.patch.object(greeting, "_ensure_worker", lambda g=None, sl=True: greeting._group_state(g or "local")):
            greeting.notify_tracks(a, camera_id="cam-A")
            greeting.notify_tracks(b, camera_id="cam-B")
        q = greeting._group_state("local")["queue"]
        trong_hang = [q.get_nowait()[0] for _ in range(q.qsize())]
        self.assertEqual(len(trong_hang), 2, f"mất người: {trong_hang}")
        self.assertIn("le thi lan", trong_hang)


class TestCuaSoGom(GreetingTestBase):
    """Luồng nền phải THẬT SỰ gom, chứ không chỉ có hàm gom nằm đó."""

    def test_ba_nguoi_den_lien_nhau_ra_mot_cau(self):
        goi = []
        q = greeting._group_state("local")["queue"]
        with mock.patch.object(greeting, "BATCH_WINDOW", 0.25), \
             mock.patch.object(greeting, "BATCH_MAX_WAIT", 1.0), \
             mock.patch.object(greeting, "_handle_batch", lambda keys, g=None, sl=True: goi.append(list(keys))):
            luong = threading.Thread(target=greeting._worker, args=("local", True), daemon=True)
            luong.start()
            for key in ("nguyen van trung", "nguyen minh tu", "le thi lan"):
                q.put((key, time.time()))
                time.sleep(0.05)
            time.sleep(1.0)

        self.assertEqual(len(goi), 1, f"phải gom thành 1 lượt, thực tế {len(goi)}: {goi}")
        self.assertEqual(len(goi[0]), 3)

    def test_den_cach_xa_nhau_thi_tach_lam_hai_luot(self):
        goi = []
        q = greeting._group_state("local")["queue"]
        with mock.patch.object(greeting, "BATCH_WINDOW", 0.2), \
             mock.patch.object(greeting, "BATCH_MAX_WAIT", 0.5), \
             mock.patch.object(greeting, "_handle_batch", lambda keys, g=None, sl=True: goi.append(list(keys))):
            luong = threading.Thread(target=greeting._worker, args=("local", True), daemon=True)
            luong.start()
            q.put(("nguyen van trung", time.time()))
            time.sleep(0.8)
            q.put(("le thi lan", time.time()))
            time.sleep(0.8)

        self.assertEqual(len(goi), 2, f"cách nhau 0,8s thì phải là hai lượt: {goi}")


class TestVungLoa(GreetingTestBase):
    """Camera cắm vào máy chủ gộp chung; camera IP chào riêng ở loa của nó."""

    def test_webcam_cam_vao_may_chu_deu_chung_mot_vung(self):
        from modules.enroll import devices

        self.assertEqual(devices.speaker_group("CAM001", "0"), ("local", True))
        self.assertEqual(devices.speaker_group("CAM003", "2"), ("local", True))

    def test_camera_rtsp_co_vung_rieng_va_chua_co_loa(self):
        from modules.enroll import devices

        group, phat_duoc = devices.speaker_group("CAM002", "rtsp://a/b")
        self.assertEqual(group, "cam:CAM002")
        self.assertFalse(phat_duoc, "chưa lắp loa thì không được đọc ra loa máy chủ")

    def test_khai_bao_loa_rieng_thi_phat_duoc(self):
        from modules.enroll import devices

        with mock.patch.dict(devices._SPEAKER_OVERRIDES, {"CAM002": "own"}):
            self.assertEqual(devices.speaker_group("CAM002", "rtsp://a/b"), ("cam:CAM002", True))

    def test_hai_vung_khac_nhau_khong_gom_chung(self):
        """Người ở phòng khác KHÔNG được đọc tên chung với người ở chỗ máy chủ."""
        a = greeting._handle_batch(["nguyen van trung"], group="local", speak_local=True)
        b = greeting._handle_batch(["le thi lan"], group="cam:CAM002", speak_local=False)
        self.assertIsNotNone(a)
        self.assertIsNotNone(b, "vùng khác phải chào riêng, không bị vùng kia chặn")
        self.assertIn("Trung", a["text"])
        self.assertIn("Lan", b["text"])
        self.assertNotIn("Lan", a["text"])
        self.assertEqual(a["speaker_group"], "local")
        self.assertEqual(b["speaker_group"], "cam:CAM002")

    def test_thoi_gian_nghi_tinh_rieng_tung_vung(self):
        """Cùng một người đi qua hai phòng thì mỗi phòng chào một lần."""
        greeting._handle_batch(["nguyen van trung"], group="local")
        lai = greeting._handle_batch(["nguyen van trung"], group="cam:CAM002", speak_local=False)
        self.assertIsNotNone(lai, "vùng khác chưa chào người này lần nào")

    def test_vung_chua_co_loa_thi_khong_doc_ra_loa_may_chu(self):
        phat = []
        with mock.patch.object(greeting, "SPEAK_LOCAL", True), \
             mock.patch.object(greeting, "_play_local", lambda path: phat.append(path)):
            greeting._handle_batch(["nguyen van trung"], group="cam:CAM002", speak_local=False)
        self.assertEqual(phat, [], "đọc ở loa máy chủ là đọc nhầm phòng")


class TestXungHo(GreetingTestBase):
    """Mỗi người giữ đúng xưng hô của mình trong câu gộp."""

    def test_moi_nguoi_mot_xung_ho(self):
        cau = greeting.build_group_greeting(
            [NGUOI["nguyen van trung"], NGUOI["le thi lan"], NGUOI["tran van son"]],
            "vi", datetime.datetime(2026, 8, 18, 8, 30),
        )
        self.assertIn("anh ", cau)   # nhân viên nam
        self.assertIn("cô ", cau)    # giám đốc nữ
        self.assertIn("bạn ", cau)   # thực tập sinh

    def test_tieng_anh_dung_mr_ms(self):
        cau = greeting.build_group_greeting(
            [NGUOI["nguyen van trung"], NGUOI["le thi lan"]], "en",
            datetime.datetime(2026, 8, 18, 8, 30),
        )
        self.assertIn("Mr.", cau)
        self.assertIn("Ms.", cau)


if __name__ == "__main__":
    unittest.main()


class TestThoiGianChaoLai(unittest.TestCase):
    """Chỉnh thời gian chào lại từ giao diện, và giữ được sau khi khởi động lại."""

    def setUp(self):
        from modules.storage import greeting
        self.g = greeting
        self.cu = (greeting.COOLDOWN, greeting.COOLDOWN_UNKNOWN)
        self.addCleanup(lambda: greeting.update_settings(cooldown=self.cu[0],
                                                         cooldown_unknown=self.cu[1]))

    def test_doi_duoc_luc_dang_chay(self):
        self.assertEqual(self.g.update_settings(cooldown=90)["cooldown"], 90.0)
        self.assertEqual(self.g.COOLDOWN, 90.0)

    def test_chan_duoi_de_loa_khong_noi_lien_tuc(self):
        """Đặt 0 thì mỗi khung hình nhận ra ai là chào lại người đó."""
        self.assertEqual(self.g.update_settings(cooldown=0)["cooldown"], self.g.COOLDOWN_MIN)

    def test_chan_tren(self):
        self.assertEqual(self.g.update_settings(cooldown=10**9)["cooldown"], self.g.COOLDOWN_MAX)

    def test_bo_trong_thi_giu_nguyen_gia_tri_kia(self):
        """Gửi mỗi 'cooldown' không được vô tình đặt lại cooldown_unknown."""
        self.g.update_settings(cooldown=100, cooldown_unknown=55)
        out = self.g.update_settings(cooldown=120)
        self.assertEqual(out["cooldown"], 120.0)
        self.assertEqual(out["cooldown_unknown"], 55.0)

    def test_ghi_xuong_dia_va_nap_lai_duoc(self):
        """Máy chủ AI tự nạp lại khi camera hỏng — mất số đã đặt là lỗi thầm lặng."""
        self.g.update_settings(cooldown=77)
        self.g.COOLDOWN = 999.0          # giả lập tiến trình mới, chưa nạp
        self.g._load_settings()
        self.assertEqual(self.g.COOLDOWN, 77.0)

    def test_khong_xoa_lich_su_da_chao(self):
        """Hạ thời gian chờ không được làm cả phòng bị chào lại một loạt ngay lúc bấm Lưu."""
        self.g._last_greeted["local|ai-do"] = 12345.0
        self.g.update_settings(cooldown=30)
        self.assertIn("local|ai-do", self.g._last_greeted)


class TestNguoiVuaThem(GreetingTestBase):
    """Người VỪA được thêm phải được chào đúng tên ngay, không đợi danh bạ tự làm mới.

    Lỗi thật ngày 29/9/2026: thêm Ly Van Khanh, train xong ra camera thử luôn.
    Model nhận ra đúng anh ấy, nhưng danh bạ đệm của phần chào nạp từ TRƯỚC lúc tạo
    hồ sơ (chỉ làm mới 5 phút một lần) nên tra không thấy tên -> chào "người lạ"
    5 lần liền.
    """

    def setUp(self):
        super().setUp()
        greeting._nap_lai_luc = -1e9
        self.goi = 0
        moi = dict(NGUOI, **{"ly van khanh": {"full_name": "Ly Van Khanh", "gender": "male",
                                                "position": "", "person_code": "PER009"}})

        def nap_lai(force=False):
            if force:
                self.goi += 1
                greeting._directory = dict(moi)
            return greeting._directory

        p = mock.patch.object(greeting, "_fetch_directory", nap_lai)
        p.start()
        self.addCleanup(p.stop)

    def test_nguoi_vua_them_duoc_chao_dung_ten(self):
        event = greeting._handle_batch(["ly van khanh"])
        self.assertIsNotNone(event)
        self.assertTrue(event["known"], "không được chào thành người lạ")
        self.assertIn("Khanh", event["text"])
        self.assertEqual(self.goi, 1, "phải nạp lại danh bạ đúng một lần")

    def test_ten_that_su_khong_co_thi_khong_goi_backend_lien_tuc(self):
        """Người đã bị xoá khỏi CSDL: nạp lại một lần rồi thôi, không mỗi lời chào một lượt."""
        for _ in range(5):
            greeting._handle_batch(["nguoi da xoa"])
        self.assertEqual(self.goi, 1)
