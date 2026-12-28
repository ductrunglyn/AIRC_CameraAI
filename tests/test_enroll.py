"""Kiểm thử phần ghi danh không chạm (giai đoạn A và B).

Không cần camera, không cần loa, không cần mạng: phần đọc tiếng và phần gọi
backend đều được thay bằng bản giả, còn hình học thì dựng thẳng bằng số.
"""
import os
import sys
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Tên quản trị viên giả cho bài kiểm thử — đặt TRƯỚC khi nạp mã, không dùng tên trong modules/.env.
os.environ["ENROLL_ADMIN_NAMES"] = "Nguyen Van Trung"

from modules.enroll import devices, pose  # noqa: E402


def face(nose_dx=0.0, nose_v=0.5, width=100.0, left=0.0, top=0.0):
    """Dựng một bộ 5 điểm mốc với độ lệch ngang và tỉ lệ dọc cho trước.

    Mắt và miệng đặt đối xứng quanh trục giữa, nên trục giữa tính từ 4 điểm đó
    rơi đúng vào tâm; mũi được đặt lệch đi theo tham số để tạo ra tư thế mong muốn.
    """
    cx = left + width / 2.0
    eye_y = top + 40.0
    mouth_y = top + 80.0
    span = mouth_y - eye_y
    lm = [
        (cx - 20.0, eye_y),      # mắt trái
        (cx + 20.0, eye_y),      # mắt phải
        (cx + nose_dx * width, eye_y + nose_v * span),  # mũi
        (cx - 15.0, mouth_y),    # khoé miệng trái
        (cx + 15.0, mouth_y),    # khoé miệng phải
    ]
    box = (left, top, left + width, top + 120.0)
    return lm, box


class PoseRatios(unittest.TestCase):
    def test_khuon_mat_chinh_dien(self):
        lm, box = face(nose_dx=0.0, nose_v=0.52)
        h, v = pose.ratios(lm, box)
        self.assertAlmostEqual(h, 0.0, places=6)
        self.assertAlmostEqual(v, 0.52, places=6)
        self.assertEqual(pose.classify(lm, box), pose.FRONT)

    def test_ti_le_doc_khop_so_do_thuc_te(self):
        """Trung vị đo được trên ảnh thật là 0.512 — phải rơi vào dải chính diện."""
        lm, box = face(nose_dx=0.0, nose_v=0.512)
        self.assertEqual(pose.classify(lm, box), pose.FRONT)

    def test_ca_hai_bien_cua_dai_chinh_dien_van_la_chinh_dien(self):
        for v in (0.463, 0.590):  # p5 và p95 đo được trên ảnh thật
            lm, box = face(nose_dx=0.0, nose_v=v)
            self.assertEqual(pose.classify(lm, box), pose.FRONT, f"v={v}")

    def test_quay_trai_va_phai(self):
        lm, box = face(nose_dx=0.30)
        self.assertEqual(pose.classify(lm, box), pose.LEFT)
        lm, box = face(nose_dx=-0.30)
        self.assertEqual(pose.classify(lm, box), pose.RIGHT)

    def test_nguoc_len_va_cui_xuong(self):
        lm, box = face(nose_v=0.20)
        self.assertEqual(pose.classify(lm, box), pose.UP)
        lm, box = face(nose_v=0.90)
        self.assertEqual(pose.classify(lm, box), pose.DOWN)

    def test_khong_chia_cho_khong_khi_mat_nghieng_het_co(self):
        """Mặt nghiêng gần 90 độ: mắt và miệng gần như cùng độ cao."""
        lm = [(50, 50), (60, 50), (55, 51), (50, 50.2), (60, 50.2)]
        box = (0, 0, 100, 120)
        self.assertIsNone(pose.ratios(lm, box))
        self.assertIsNone(pose.classify(lm, box))

    def test_ti_le_khong_doi_khi_khuon_mat_to_nho_khac_nhau(self):
        """Cùng tư thế, khác kích thước và vị trí -> cùng kết quả."""
        a = pose.ratios(*face(nose_dx=0.12, nose_v=0.55, width=80, left=10, top=20))
        b = pose.ratios(*face(nose_dx=0.12, nose_v=0.55, width=300, left=500, top=90))
        self.assertAlmostEqual(a[0], b[0], places=6)
        self.assertAlmostEqual(a[1], b[1], places=6)


class Coverage(unittest.TestCase):
    def test_phai_giu_du_so_khung_moi_tinh_la_dat(self):
        cov = pose.PoseCoverage(hold_frames=3)
        lm, box = face(nose_dx=0.0, nose_v=0.52)
        self.assertIsNone(cov.update(lm, box))
        self.assertIsNone(cov.update(lm, box))
        self.assertEqual(cov.update(lm, box), pose.FRONT)
        self.assertIn(pose.FRONT, cov.done)

    def test_luot_qua_mot_huong_khong_duoc_tinh(self):
        """Đầu xoay ngang qua vị trí 'ngước lên' đúng một khung thì không tính."""
        cov = pose.PoseCoverage(hold_frames=3)
        cov.update(*face(nose_v=0.20))          # thoáng qua UP
        cov.update(*face(nose_dx=0.30))         # rồi sang LEFT
        self.assertNotIn(pose.UP, cov.done)

    def test_du_nam_huong_thi_hoan_tat(self):
        cov = pose.PoseCoverage(hold_frames=1)
        for lm, box in (
            face(nose_dx=0.0, nose_v=0.52),
            face(nose_dx=0.30),
            face(nose_dx=-0.30),
            face(nose_v=0.20),
            face(nose_v=0.90),
        ):
            cov.update(lm, box)
        self.assertTrue(cov.complete)
        self.assertEqual(cov.missing, [])


class AudioRouting(unittest.TestCase):
    def test_webcam_cam_thang_vao_may_thi_co_tieng(self):
        ep = devices.audio_for("CAM001", "0")
        self.assertTrue(ep.can_speak and ep.can_listen)
        self.assertIsNone(devices.missing_hardware(ep))

    def test_camera_ip_thi_chua_co_tieng(self):
        ep = devices.audio_for("CAM002", "rtsp://192.168.1.20/stream")
        self.assertFalse(ep.can_speak)
        self.assertIn("chưa có loa và micro", devices.missing_hardware(ep))

    def test_khai_bao_tay_thang_suy_luan_tu_dong(self):
        """Lắp loa cho camera IP thì chỉ cần khai báo, không phải sửa mã."""
        with mock.patch.dict(devices._OVERRIDES, {"CAM002": devices.LOCAL}, clear=False):
            ep = devices.audio_for("CAM002", "rtsp://192.168.1.20/stream")
            self.assertTrue(ep.can_speak)
            self.assertIsNone(devices.missing_hardware(ep))


class AdminCheck(unittest.TestCase):
    def test_chi_dung_ten_khai_bao_moi_la_quan_tri(self):
        from modules.enroll import session

        self.assertTrue(session.is_admin("Nguyen Van Trung"))
        self.assertTrue(session.is_admin("  nguyen van trung  "))
        self.assertFalse(session.is_admin("Pham Van Son"))
        self.assertFalse(session.is_admin("Unknown"))
        self.assertFalse(session.is_admin(None))


class GestureShapes(unittest.TestCase):
    """Phân loại cử chỉ chỉ dựa vào hình học, kiểm được mà không cần MediaPipe."""

    class P:
        def __init__(self, x, y):
            self.x, self.y = x, y

    def hand(self, long_up, thumb_up, thumb_above_index=True):
        # 21 điểm; chỉ những chỉ số được dùng mới cần đúng.
        lm = [self.P(0.5, 0.5) for _ in range(21)]
        for name, tip, pip in (("index", 8, 6), ("middle", 12, 10), ("ring", 16, 14), ("pinky", 20, 18)):
            up = name in long_up
            lm[tip] = self.P(0.5, 0.3 if up else 0.7)
            lm[pip] = self.P(0.5, 0.5)
        # Tay phải: ngón cái duỗi khi đầu ngón nằm bên TRÁI đốt giữa.
        lm[4] = self.P(0.3 if thumb_up else 0.7, 0.2 if thumb_above_index else 0.9)
        lm[2] = self.P(0.5, 0.5)
        return lm

    def test_ban_tay_mo(self):
        from modules.enroll import gesture

        lm = self.hand({"index", "middle", "ring", "pinky"}, thumb_up=True)
        self.assertEqual(gesture._classify(lm, "Right"), gesture.OPEN_PALM)

    def test_nam_tay(self):
        from modules.enroll import gesture

        lm = self.hand(set(), thumb_up=False)
        self.assertEqual(gesture._classify(lm, "Right"), gesture.FIST)

    def test_ngon_cai_gio_len(self):
        from modules.enroll import gesture

        lm = self.hand(set(), thumb_up=True, thumb_above_index=True)
        self.assertEqual(gesture._classify(lm, "Right"), gesture.THUMBS_UP)

    def test_ngon_cai_chia_ngang_khong_phai_dong_y(self):
        """Nắm tay hờ, ngón cái chìa ngang -> không được tính là đồng ý."""
        from modules.enroll import gesture

        lm = self.hand(set(), thumb_up=True, thumb_above_index=False)
        self.assertEqual(gesture._classify(lm, "Right"), gesture.FIST)

    def test_tay_trai_va_tay_phai_deu_nhan_duoc_ngon_cai(self):
        from modules.enroll import gesture

        lm = self.hand(set(), thumb_up=True)
        lm[4] = self.P(0.7, 0.2)  # tay trái: đầu ngón nằm bên PHẢI đốt giữa
        self.assertEqual(gesture._classify(lm, "Left"), gesture.THUMBS_UP)


class GestureLifecycle(unittest.TestCase):
    def test_khong_bat_thi_khong_cham_vao_mo_hinh(self):
        """Yêu cầu rõ ràng: mô hình không được chạy liên tục cùng hệ thống."""
        from modules.enroll import gesture

        gesture.disarm()
        with mock.patch.object(gesture, "_build", side_effect=AssertionError("không được dựng")):
            self.assertIsNone(gesture.feed(object()))
        self.assertFalse(gesture.stats()["model_loaded"])

    def test_bat_roi_tat_thi_nha_mo_hinh(self):
        from modules.enroll import gesture

        gesture.arm()
        self.assertTrue(gesture.is_armed())
        gesture.disarm()
        self.assertFalse(gesture.is_armed())
        self.assertFalse(gesture.stats()["model_loaded"])


class SessionFlow(unittest.TestCase):
    """Đi hết máy trạng thái với loa và backend giả."""

    def setUp(self):
        import tempfile

        from modules.enroll import history, session as S

        self.S = S
        self.said = []

        # Nhật ký phải trỏ vào tệp tạm.
        #
        # arm() ghi một bản ghi thật, nên nếu không đổi đường dẫn thì mỗi lần chạy
        # kiểm thử lại bơm thêm phiên giả vào nhật ký vận hành — đúng thứ mà nhật
        # ký sinh ra để bảo đảm là đáng tin. Lần đầu chạy đã kịp đẩy 10 phiên ma
        # lên trang quản trị trước khi phát hiện.
        tmp = tempfile.NamedTemporaryFile(suffix=".jsonl", delete=False)
        tmp.close()
        self.addCleanup(lambda: os.path.exists(tmp.name) and os.unlink(tmp.name))
        log_patch = mock.patch.object(history, "LOG_PATH", tmp.name)
        log_patch.start()
        self.addCleanup(log_patch.stop)

        self.sess = S.EnrollSession()
        patcher = mock.patch.object(S.voice, "say", side_effect=lambda t, **k: self.said.append(t))
        patcher.start()
        self.addCleanup(patcher.stop)
        self.addCleanup(self.sess.reset)

    def test_camera_khong_co_tieng_thi_tu_choi_kem_huong_dan(self):
        out = self.sess.arm("CAM002", "rtsp://x/y")
        self.assertEqual(out["status"], "no_audio")
        self.assertIn("ENROLL_AUDIO_MAP", out["detail"])
        self.assertEqual(self.sess.state, self.S.IDLE)

    def test_mo_phien_o_camera_co_tieng_va_KHONG_noi_gi(self):
        """Nhận ra quản trị viên KHÔNG được phát ra tiếng nào.

        Yêu cầu người dùng 18/8/2026, và có lý do vận hành: quản trị viên đi ngang
        camera hàng chục lần mỗi ngày. Cất tiếng hỏi "có thêm người mới không" mỗi
        lần thấy mặt thì cả phòng phải nghe câu vô nghĩa liên tục, và người ta sẽ
        tắt loa — mất luôn cả phần chào hỏi.

        Ý định phải do con người phát ra: giơ bàn tay mở mới là tín hiệu bắt đầu,
        và chỉ tới lúc đó hệ thống mới lên tiếng.
        """
        out = self.sess.arm("CAM001", "0", admin_name="Nguyen Van Trung")
        self.assertEqual(out["state"], self.S.ARMED)
        self.assertEqual(self.said, [], f"bước ARMED phải im lặng, nhưng đã đọc: {self.said}")

    def test_gio_ban_tay_mo_thi_moi_bat_dau_va_moi_len_tieng(self):
        """Admin + bàn tay mở = bắt đầu chế độ thêm người mới."""
        from modules.enroll import gesture

        self.sess.arm("CAM001", "0", admin_name="Nguyen Van Trung")
        self.assertEqual(self.said, [])
        self.sess._on_armed(gesture.OPEN_PALM)
        # Lời dặn được đọc trong một LUỒNG RIÊNG, nên chờ theo trạng thái là sai:
        # _go(BRIEFING) chạy đồng bộ ngay trước khi luồng khởi động, vòng chờ thoát
        # ngay lập tức trong khi chưa câu nào được đọc. Phải chờ đúng thứ cần kiểm
        # tra — tức là chờ có câu thoại — nếu không bài kiểm thử lúc đạt lúc không.
        for _ in range(200):
            if self.said:
                break
            time.sleep(0.01)
        self.assertIn(self.sess.state, (self.S.BRIEFING, self.S.STAGING))
        self.assertTrue(any("thêm người mới" in t for t in self.said),
                        f"phải đọc lời dặn sau khi giơ tay, đã đọc: {self.said}")

    def test_cu_chi_bat_dung_o_buoc_can_cho_tay(self):
        from modules.enroll import gesture

        self.sess.arm("CAM001", "0")
        self.assertTrue(gesture.is_armed())      # ARMED cần tay
        self.sess._go(self.S.STAGING)
        self.assertFalse(gesture.is_armed())     # căn vị trí thì không
        self.sess._go(self.S.APPROVE)
        self.assertTrue(gesture.is_armed())      # duyệt thì cần

    def test_khong_du_hai_thong_tin_thi_khong_nhan(self):
        self.sess.arm("CAM001", "0")
        self.sess._go(self.S.IDENTITY)
        out = self.sess.supply_identity("Nguyen Van A", "")
        self.assertEqual(out["status"], "error")
        self.assertEqual(self.sess.state, self.S.IDENTITY)

    def test_doc_lai_dung_thu_da_nhan(self):
        self.sess.arm("CAM001", "0")
        self.sess._go(self.S.IDENTITY)
        self.sess.supply_identity("Nguyen Van A", "1999-05-28")
        self.assertEqual(self.sess.state, self.S.CONFIRM)
        self.assertTrue(any("Nguyen Van A" in s and "1999-05-28" in s for s in self.said))

    def test_tra_loi_sai_thi_quay_lai_hoi_lai(self):
        self.sess.arm("CAM001", "0")
        self.sess._go(self.S.IDENTITY)
        self.sess.supply_identity("Sai Ten", "1999-05-28")
        self.sess.answer(False)
        self.assertEqual(self.sess.state, self.S.IDENTITY)
        self.assertEqual(self.sess.identity, {})

    def test_khong_thay_admin_thi_khong_duoc_duyet(self):
        self.sess.arm("CAM001", "0")
        self.sess._go(self.S.APPROVE)
        self.sess._admin_seen_at = 0.0  # admin không trong khung hình
        out = self.sess.answer(True)
        self.assertEqual(out["status"], "need_admin")
        self.assertEqual(self.sess.state, self.S.APPROVE)

    def test_thay_admin_thi_duyet_duoc(self):
        import time as _t

        self.sess.arm("CAM001", "0")
        self.sess.identity = {"full_name": "A", "birth_date": "2000-01-01"}
        self.sess._go(self.S.APPROVE)
        self.sess._admin_seen_at = _t.monotonic()
        with mock.patch.object(self.sess, "_start_training") as started:
            self.sess.answer(True)
            started.assert_called_once()

    def test_qua_gio_o_buoc_quay_thi_quay_lai_can_vi_tri_chu_khong_huy_han(self):
        self.sess.arm("CAM001", "0")
        self.sess._go(self.S.CAPTURE)
        self.sess.entered_at -= self.S.TIMEOUTS[self.S.CAPTURE] + 1
        with mock.patch.object(self.sess, "_safe_stop_recording"):
            self.sess._check_timeout()
        self.assertEqual(self.sess.state, self.S.STAGING)

    def test_qua_gio_o_buoc_khac_thi_huy_han(self):
        self.sess.arm("CAM001", "0")
        self.sess._go(self.S.CONFIRM)
        self.sess.entered_at -= self.S.TIMEOUTS[self.S.CONFIRM] + 1
        self.sess._check_timeout()
        self.assertEqual(self.sess.state, self.S.IDLE)

    def test_dong_thoi_hai_phien_thi_phien_sau_bi_tu_choi(self):
        self.sess.arm("CAM001", "0")
        self.sess._go(self.S.CAPTURE)
        out = self.sess.arm("CAM001", "0")
        self.assertEqual(out["status"], "busy")


if __name__ == "__main__":
    unittest.main()


class TestChanCameraKhongPhaiChinh(unittest.TestCase):
    """Chỉ camera chính mới đổ khung hình vào phiên ghi danh.

    LỖI THẬT (18/8/2026): mở phiên ở CAM003 thì trạng thái vẫn báo "armed" rồi nằm
    im tới hết giờ. Người đứng trước camera vẫy tay mãi không thấy máy phản ứng, và
    không có dòng nhật ký nào nói vì sao. Nguyên nhân nằm ở tận
    `observe_enroll=worker.is_main` trong storage/main.py, cách đó ba lớp.
    """

    def _worker(self, code):
        return type("W", (), {"camera_code": code})()

    def test_dung_camera_chinh_thi_cho_qua(self):
        from modules.enroll import session as s
        gia = mock.MagicMock()
        gia.main_worker.return_value = self._worker("CAM001")
        with mock.patch.dict(sys.modules, {"modules.storage.main": gia,
                                           "modules.storage": mock.MagicMock(main=gia)}):
            self.assertIsNone(s._ly_do_khong_phai_camera_chinh("CAM001"))

    def test_khac_camera_chinh_thi_tu_choi_kem_ly_do(self):
        from modules.enroll import session as s
        gia = mock.MagicMock()
        gia.main_worker.return_value = self._worker("CAM001")
        with mock.patch.dict(sys.modules, {"modules.storage.main": gia,
                                           "modules.storage": mock.MagicMock(main=gia)}):
            ly_do = s._ly_do_khong_phai_camera_chinh("CAM003")
        self.assertIsNotNone(ly_do)
        self.assertIn("CAM001", ly_do)
        self.assertIn("CAM003", ly_do)

    def test_chua_co_camera_nao_chay_thi_KHONG_chan(self):
        """Chặn nhầm khó hiểu hơn là để phiên hết giờ.

        Máy chủ vừa khởi động, hoặc đang chạy kiểm thử, thì chưa có worker nào.
        Bản vá đầu tiên của tôi chặn luôn ca này và làm hỏng 3 bài đang có.
        """
        from modules.enroll import session as s
        gia = mock.MagicMock()
        gia.main_worker.return_value = None
        with mock.patch.dict(sys.modules, {"modules.storage.main": gia,
                                           "modules.storage": mock.MagicMock(main=gia)}):
            self.assertIsNone(s._ly_do_khong_phai_camera_chinh("CAM001"))


class TestDuBonGocLaDat(unittest.TestCase):
    """Bốn trên năm góc mặt là đạt, và không phải chờ hết hạn 75 giây.

    Yêu cầu người dùng 18/8/2026. Góc thứ năm thường là góc người chưa quen làm mãi
    không xong; bắt đủ cả năm nghĩa là họ loay hoay tới hết giờ rồi phải quay lại từ
    đầu.
    """

    def setUp(self):
        from modules.enroll import pose
        self.cov = pose.PoseCoverage()
        self.D = pose.DIRECTIONS

    def _lay(self, n):
        for d in list(self.D)[:n]:
            self.cov.done.add(d)

    def test_ba_goc_chua_du(self):
        self._lay(3)
        self.assertFalse(self.cov.enough)

    def test_bon_goc_la_du(self):
        self._lay(4)
        self.assertTrue(self.cov.enough)
        self.assertFalse(self.cov.complete, "đủ KHÔNG có nghĩa là trọn vẹn")

    def test_nam_goc_van_la_tron_ven(self):
        self._lay(5)
        self.assertTrue(self.cov.enough)
        self.assertTrue(self.cov.complete)

    def test_nguong_doc_tu_bien_moi_truong(self):
        import importlib
        from modules.enroll import pose
        with mock.patch.dict(os.environ, {"ENROLL_MIN_ANGLES": "3"}):
            importlib.reload(pose)
            self.assertEqual(pose.MIN_ANGLES, 3)
        importlib.reload(pose)
        self.assertEqual(pose.MIN_ANGLES, 4)

    def test_nguong_khong_vuot_qua_so_goc_co_that(self):
        """Khai 99 thì không được biến thành điều kiện không bao giờ đạt."""
        import importlib
        from modules.enroll import pose
        with mock.patch.dict(os.environ, {"ENROLL_MIN_ANGLES": "99"}):
            importlib.reload(pose)
            self.assertEqual(pose.MIN_ANGLES, len(pose.DIRECTIONS))
        importlib.reload(pose)


class TestHetHanNhungDuGoc(unittest.TestCase):
    """Hết hạn cứng mà đã đủ góc tối thiểu thì NHẬN, không bắt quay lại từ đầu."""

    def test_het_han_du_goc_thi_di_tiep_chu_khong_lam_lai(self):
        from modules.enroll import session as s

        from modules.enroll import pose

        sess = s.EnrollSession()
        said = []
        with mock.patch.object(s.voice, "say", side_effect=lambda t, **k: said.append(t)), \
             mock.patch.object(sess, "_safe_stop_recording") as lam_lai:
            sess.state = s.CAPTURE
            sess.entered_at = 0.0            # đã quá hạn từ lâu
            for d in list(pose.DIRECTIONS)[:4]:
                sess.coverage.done.add(d)
            sess._check_timeout()

        self.assertEqual(sess.state, s.IDENTITY, "đủ 4 góc thì phải đi tiếp sang bước hỏi tên")
        lam_lai.assert_not_called()
        self.assertTrue(any("4 góc" in t for t in said), f"đã đọc: {said}")


class TestTuSanSangKhiThayAdmin(unittest.TestCase):
    """Bỏ nút "Mở phiên": thấy mặt admin thì im lặng sẵn sàng, thấy thêm bàn tay
    xòe thì mới bắt đầu thêm người mới.

    Yêu cầu người dùng 25/8/2026. Điều kiện là CẢ HAI cùng có: chỉ mặt admin thôi
    thì không đủ, chỉ bàn tay thôi cũng không đủ.
    """

    def setUp(self):
        from modules.enroll import session as s, gesture
        self.S, self.G = s, gesture
        self.sess = s.EnrollSession()
        self.said = []
        self.p_say = mock.patch.object(s.voice, "say", side_effect=lambda t, **k: self.said.append(t))
        self.p_say.start(); self.addCleanup(self.p_say.stop)
        # Phiên vừa dựng xong cũng đang trong thời gian nghỉ (reset() được gọi từ
        # __init__), nên phải xoá đi mới thử được trạng thái bình thường. Riêng bài
        # kiểm tra thời gian nghỉ thì tự gọi reset() để bật lại.
        self.sess._khoa_tu_dong_den = 0.0
        self.khung = "khung-hinh-gia"

    def _track(self, ten):
        return type("T", (), {"name": ten})()

    def _bat_dau_gia(self):
        """Thay _bat_dau_tu_dong bằng bản đếm số lần gọi."""
        m = mock.patch.object(self.sess, "_bat_dau_tu_dong")
        return m.start(), m

    def test_chi_thay_admin_KHONG_du_de_bat_dau(self):
        goi, m = self._bat_dau_gia(); self.addCleanup(m.stop)
        with mock.patch.object(self.G, "feed", return_value=None), \
             mock.patch.object(self.G, "arm") as bat_tay:
            self.sess.observe(self.khung, [], [self._track("Nguyen Van Trung")])
        bat_tay.assert_called()          # có bật bộ nhận cử chỉ
        goi.assert_not_called()          # nhưng CHƯA bắt đầu

    def test_thay_admin_VA_ban_tay_xoe_thi_bat_dau(self):
        goi, m = self._bat_dau_gia(); self.addCleanup(m.stop)
        with mock.patch.object(self.G, "feed", return_value=self.G.OPEN_PALM), \
             mock.patch.object(self.G, "arm"):
            self.sess.observe(self.khung, [], [self._track("Nguyen Van Trung")])
        goi.assert_called_once()

    def test_ban_tay_xoe_ma_KHONG_co_admin_thi_khong_bat_dau(self):
        """Người lạ giơ tay không được mở luồng thêm người."""
        goi, m = self._bat_dau_gia(); self.addCleanup(m.stop)
        with mock.patch.object(self.G, "feed", return_value=self.G.OPEN_PALM) as doc, \
             mock.patch.object(self.G, "arm") as bat_tay:
            self.sess.observe(self.khung, [], [self._track("Nguyen Van A")])
        bat_tay.assert_not_called()      # không admin thì không chạy MediaPipe
        doc.assert_not_called()
        goi.assert_not_called()

    def test_khong_thay_ai_thi_khong_chay_mediapipe(self):
        """Camera giám sát cả ngày không có admin thì chi phí phải bằng không."""
        with mock.patch.object(self.G, "arm") as bat_tay, \
             mock.patch.object(self.G, "feed") as doc:
            self.sess.observe(self.khung, [], [])
        bat_tay.assert_not_called()
        doc.assert_not_called()

    def test_admin_roi_khoi_khung_qua_lau_thi_het_hieu_luc(self):
        goi, m = self._bat_dau_gia(); self.addCleanup(m.stop)
        self.sess._admin_seen_at = time.monotonic() - (self.S.ADMIN_PRESENT_WINDOW + 1)
        with mock.patch.object(self.G, "feed", return_value=self.G.OPEN_PALM), \
             mock.patch.object(self.G, "arm") as bat_tay:
            self.sess.observe(self.khung, [], [])
        bat_tay.assert_not_called()
        goi.assert_not_called()

    def test_vua_xong_phien_thi_nghi_da_khong_mo_lai_ngay(self):
        """Tay còn đang giơ từ phiên trước không được mở phiên mới."""
        goi, m = self._bat_dau_gia(); self.addCleanup(m.stop)
        self.sess.reset()                # mọi lối kết thúc đều qua đây
        with mock.patch.object(self.G, "feed", return_value=self.G.OPEN_PALM), \
             mock.patch.object(self.G, "arm"):
            self.sess.observe(self.khung, [], [self._track("Nguyen Van Trung")])
        goi.assert_not_called()

    def test_tat_duoc_bang_bien_moi_truong(self):
        goi, m = self._bat_dau_gia(); self.addCleanup(m.stop)
        with mock.patch.object(self.S, "AUTO_ARM", False), \
             mock.patch.object(self.G, "feed", return_value=self.G.OPEN_PALM), \
             mock.patch.object(self.G, "arm") as bat_tay:
            self.sess.observe(self.khung, [], [self._track("Nguyen Van Trung")])
        bat_tay.assert_not_called()
        goi.assert_not_called()

    def test_khong_sinh_nhat_ky_phien_khi_chi_dung_canh(self):
        """Admin đi ngang camera không được đẻ ra một dòng "đã huỷ" trong nhật ký."""
        with mock.patch.object(self.S.history, "start") as ghi, \
             mock.patch.object(self.G, "feed", return_value=None), \
             mock.patch.object(self.G, "arm"):
            for _ in range(5):
                self.sess.observe(self.khung, [], [self._track("Nguyen Van Trung")])
        ghi.assert_not_called()
        self.assertEqual(self.sess.state, self.S.IDLE)


class TestLuuKhuonMatDaCat(unittest.TestCase):
    """Lịch sử xuất hiện chỉ lưu khuôn mặt ĐÃ CHỐT, và lưu ảnh mặt đã cắt.

    LỖI THẬT (25/8/2026): nhãn của bộ bám vết khi chưa đủ phiếu là "..." (chữ
    "Face..." trên màn hình), nhưng query_person_by_name lùi mọi tên lạ về bản ghi
    giữ chỗ "Unknown" — nên mặt còn đang đoán dở vẫn vào lịch sử, đội lốt người lạ.
    """

    def test_bo_mat_chua_chot_giu_mat_da_chot(self):
        from modules.storage import main as storage
        vao = [
            {"name": "...", "settled": False},
            {"name": "Nguyen Van Trung", "settled": True},
            {"name": "Unknown", "settled": True},
            {"name": "...", "settled": False},
        ]
        ra = storage.chi_giu_mat_da_chot(vao)
        self.assertEqual([p["name"] for p in ra], ["Nguyen Van Trung", "Unknown"],
                         "phải giữ CẢ người lạ đã chốt, chỉ bỏ mặt còn đang đoán")

    def test_danh_sach_rong_khong_lam_vo(self):
        from modules.storage import main as storage
        self.assertEqual(storage.chi_giu_mat_da_chot(None), [])
        self.assertEqual(storage.chi_giu_mat_da_chot([]), [])

    def test_thieu_co_settled_thi_coi_nhu_chua_chot(self):
        """Dữ liệu cũ không có trường này — thà bỏ sót còn hơn lưu rác."""
        from modules.storage import main as storage
        self.assertEqual(storage.chi_giu_mat_da_chot([{"name": "A"}]), [])


class TestCatKhuonMat(unittest.TestCase):
    def setUp(self):
        import numpy as np
        from modules.storage import person_data
        self.pd = person_data
        self.img = np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)

    def test_cat_kem_le_rong_hon_khung_goc(self):
        """Cắt sát khung thì mất cằm, trán, tai — nhìn ảnh không ra ai."""
        crop = self.pd.cat_khuon_mat(self.img, [100, 100, 200, 220])
        self.assertIsNotNone(crop)
        self.assertGreater(crop.shape[1], 100)   # rộng hơn 100 điểm ảnh gốc
        self.assertGreater(crop.shape[0], 120)

    def test_khung_sat_mep_khong_ra_toa_do_am(self):
        """Cộng lề vào khung sát mép ra toạ độ âm; cắt kiểu đó trả mảng RỖNG chứ
        không báo lỗi, và ảnh hỏng chỉ lộ ra khi người dùng mở lịch sử."""
        crop = self.pd.cat_khuon_mat(self.img, [0, 0, 80, 90])
        self.assertIsNotNone(crop)
        self.assertGreater(crop.size, 0)

    def test_mat_qua_nho_thi_bo(self):
        self.assertIsNone(self.pd.cat_khuon_mat(self.img, [10, 10, 30, 30]))

    def test_khong_co_khung_hoac_anh_thi_bo(self):
        self.assertIsNone(self.pd.cat_khuon_mat(self.img, None))
        self.assertIsNone(self.pd.cat_khuon_mat(None, [10, 10, 100, 100]))

    # --- Bộ lọc "khuôn mặt đầy đủ" -------------------------------------------
    #
    # Ba loại rác dưới đây đều LẤY TỪ DỮ LIỆU THẬT ngày 9/9/2026, không phải bịa
    # ra cho đủ bài: một hộp đèn trên tường bị nhận là mặt và lưu vào hồ sơ
    # "Stranger 1" lẫn "Stranger 3"; "Stranger 4" lưu hai tấm chỉ có cằm và trần
    # nhà vì người đứng quá sát camera nên mắt nằm ngoài khung hình.

    def _mat_chuan(self, box=(100, 100, 200, 220)):
        """Một khuôn mặt hợp lệ: khung nằm gọn trong ảnh, 5 điểm mốc đúng chỗ."""
        import numpy as np
        x1, y1, x2, y2 = box
        w, h = x2 - x1, y2 - y1
        kps = np.array([
            [x1 + w * 0.30, y1 + h * 0.38],   # mắt trái
            [x1 + w * 0.70, y1 + h * 0.38],   # mắt phải
            [x1 + w * 0.50, y1 + h * 0.62],   # mũi
            [x1 + w * 0.35, y1 + h * 0.83],   # khoé miệng trái
            [x1 + w * 0.65, y1 + h * 0.83],   # khoé miệng phải
        ], dtype=np.float32)
        return {"image": self.img, "face_box": list(box), "kps": kps,
                "det_score": 0.85, "score": 0.9}

    def test_mat_hop_le_thi_dat(self):
        f = self._mat_chuan()
        dat, vi_sao = self.pd.mat_day_du(f["image"], f["face_box"], f["kps"], f["det_score"])
        self.assertTrue(dat, f"khuôn mặt hợp lệ bị loại: {vi_sao}")

    def test_loai_vat_the_nhan_nham(self):
        """Hộp đèn trên tường: bộ dò không chắc chắn."""
        f = self._mat_chuan()
        dat, vi_sao = self.pd.mat_day_du(f["image"], f["face_box"], f["kps"], 0.55)
        self.assertFalse(dat)
        self.assertIn("không chắc", vi_sao)

    def test_loai_mat_bi_cat_cut(self):
        """Người quá sát camera: trán và mắt nằm ngoài khung hình."""
        f = self._mat_chuan(box=(100, -40, 200, 80))
        dat, vi_sao = self.pd.mat_day_du(f["image"], f["face_box"], f["kps"], 0.85)
        self.assertFalse(dat)
        self.assertIn("cắt cụt", vi_sao)

    def test_loai_mat_dinh_mep_khung_hinh(self):
        f = self._mat_chuan(box=(1, 100, 101, 220))
        dat, _ = self.pd.mat_day_du(f["image"], f["face_box"], f["kps"], 0.85)
        self.assertFalse(dat, "mặt dính mép trái vẫn được cho qua")

    def test_loai_khi_diem_moc_xep_sai(self):
        """Miệng nằm trên mắt thì đó không phải mặt người."""
        import numpy as np
        f = self._mat_chuan()
        k = np.array(f["kps"], dtype=np.float32)
        k[[0, 1, 3, 4]] = k[[3, 4, 0, 1]]
        dat, vi_sao = self.pd.mat_day_du(f["image"], f["face_box"], k, 0.85)
        self.assertFalse(dat)
        self.assertIn("thứ tự", vi_sao)

    def test_loai_khi_khong_co_diem_moc(self):
        f = self._mat_chuan()
        dat, _ = self.pd.mat_day_du(f["image"], f["face_box"], None, 0.85)
        self.assertFalse(dat)

    def test_loai_anh_gay_va_mat_nghieng_han(self):
        """Ảnh chụp sau gáy: bộ dò vẫn khoanh đúng cái đầu, ảnh vẫn nét, vẫn nằm
        gọn trong khung hình — nhưng nhìn vào không thấy mặt ai.

        Đây là loại rác lọt qua TẤT CẢ những phép kiểm khác, kể cả phép dò lại.
        Đo trên đúng ảnh thật đang nằm trong lịch sử ngày 9/9/2026: mặt nhìn được
        có hai mắt cách nhau 0.40-0.51 bề ngang khung, ảnh gáy chỉ 0.08-0.10.
        """
        import numpy as np
        f = self._mat_chuan()
        x1, y1, x2, y2 = f["face_box"]
        w, h = x2 - x1, y2 - y1
        # Hai mắt chồng gần lên nhau, mũi dạt hẳn sang một bên — đúng hình dạng
        # mà bộ dò trả về khi người ta quay lưng lại.
        gay = np.array([
            [x1 + w * 0.44, y1 + h * 0.38],
            [x1 + w * 0.52, y1 + h * 0.38],
            [x1 + w * 0.85, y1 + h * 0.62],
            [x1 + w * 0.60, y1 + h * 0.83],
            [x1 + w * 0.80, y1 + h * 0.83],
        ], dtype=np.float32)
        dat, vi_sao = self.pd.mat_day_du(f["image"], f["face_box"], gay, 0.85)
        self.assertFalse(dat, "ảnh gáy vẫn được cho qua")
        self.assertTrue("mắt quá gần" in vi_sao or "quay đi" in vi_sao, vi_sao)

    def test_do_lai_cung_phai_kiem_hinh_hoc(self):
        """Phép dò lại không được dừng ở 'có dò ra cái gì đó không'.

        Bỏ sót đúng chỗ này là lý do đợt dọn dữ liệu cũ 9/9/2026 giữ lại hai ảnh
        gáy: bộ dò khoanh đúng cái đầu nên nó báo đạt.
        """
        import numpy as np
        crop = np.zeros((200, 200, 3), dtype=np.uint8)
        box = (10, 10, 190, 190)
        gay = np.array([[90, 70], [100, 70], [170, 120], [120, 160], [160, 160]],
                       dtype=np.float32)
        with mock.patch.object(self.pd, "XAC_MINH_LAI", True), \
             mock.patch("modules.multi_task.face_engine.get_engine") as ge:
            ge.return_value.detect.return_value = [(box, gay, 0.9)]
            self.assertFalse(self.pd._dung_la_mat(crop),
                             "dò lại ra một cái đầu quay lưng mà vẫn cho qua")

    # --- Chọn ảnh ------------------------------------------------------------

    def test_chi_luu_mot_anh_moi_nguoi(self):
        """Năm khung của CÙNG một người chỉ ra ĐÚNG MỘT ảnh.

        Trước đây lưu 3 tấm chụp cách nhau vài trăm mili giây — gần như giống hệt
        nhau, tốn gấp ba dung lượng Cloudinary mà không thêm thông tin gì.
        """
        import numpy as np
        mo = np.full((480, 640, 3), 128, dtype=np.uint8)      # phẳng lì -> độ nét 0
        faces = []
        for _ in range(4):
            f = self._mat_chuan()
            f["image"] = mo
            faces.append(f)
        faces.append(self._mat_chuan())                       # tấm nét nhất

        da_tai = []
        with mock.patch.object(self.pd, "XAC_MINH_LAI", False), \
             mock.patch.object(self.pd, "upload_image",
                               side_effect=lambda img, folder=None: da_tai.append(img) or "u"):
            urls = self.pd.upload_face_crops(faces)

        self.assertEqual(len(urls), 1, "mỗi người chỉ được lưu đúng một ảnh")
        self.assertEqual(self.pd.MAX_FACE_CROPS, 1)
        self.assertGreater(self.pd._do_net(da_tai[0]), 0.0, "phải chọn tấm nét nhất")

    def test_nhieu_nguoi_thi_moi_nguoi_mot_anh(self):
        """Hai người trong cùng một đoạn video -> mỗi người một ảnh riêng.

        Việc gom nhóm chạy theo TỪNG NGƯỜI, nên giới hạn 1 ảnh là 1 ảnh mỗi
        người chứ không phải 1 ảnh cho cả đoạn video.
        """
        da_tai = []
        with mock.patch.object(self.pd, "XAC_MINH_LAI", False), \
             mock.patch.object(self.pd, "upload_image",
                               side_effect=lambda img, folder=None: da_tai.append(img) or "u"):
            a = self.pd.upload_face_crops([self._mat_chuan(), self._mat_chuan()])
            b = self.pd.upload_face_crops([self._mat_chuan(box=(300, 100, 400, 220))])
        self.assertEqual(len(a), 1)
        self.assertEqual(len(b), 1)
        self.assertEqual(len(da_tai), 2, "hai người phải ra hai ảnh")

    def test_uu_tien_mat_chinh_dien(self):
        """Cùng độ nét thì tấm chính diện phải thắng tấm nghiêng."""
        import numpy as np
        chinh_dien = self._mat_chuan()
        nghieng = self._mat_chuan()
        k = np.array(nghieng["kps"], dtype=np.float32)
        k[2][0] = k[0][0]          # mũi dạt hẳn về phía mắt trái
        nghieng["kps"] = k
        self.assertGreater(
            self.pd._diem_chan_dung(self.img[100:220, 100:200], chinh_dien),
            self.pd._diem_chan_dung(self.img[100:220, 100:200], nghieng),
        )

    def test_do_lai_khong_ra_mat_thi_bo(self):
        """Lớp xác minh cuối: dò lại trên chính ảnh đã cắt."""
        with mock.patch.object(self.pd, "XAC_MINH_LAI", True), \
             mock.patch.object(self.pd, "_dung_la_mat", return_value=False), \
             mock.patch.object(self.pd, "upload_image", side_effect=AssertionError("không được tải lên")):
            self.assertEqual(self.pd.upload_face_crops([self._mat_chuan()]), [])

    def test_bo_do_hong_thi_cho_qua_chu_khong_chan_het(self):
        """Fail-open: bộ dò lỗi mà chặn hết ảnh thì tính năng im lặng chết."""
        with mock.patch.object(self.pd, "XAC_MINH_LAI", True), \
             mock.patch("modules.multi_task.face_engine.get_engine",
                        side_effect=RuntimeError("thiếu model")):
            import numpy as np
            self.assertTrue(self.pd._dung_la_mat(np.zeros((60, 60, 3), dtype=np.uint8)))

    def test_mot_anh_hong_khong_lam_hong_ca_luot(self):
        with mock.patch.object(self.pd, "XAC_MINH_LAI", False), \
             mock.patch.object(self.pd, "upload_image", side_effect=RuntimeError("mạng hỏng")):
            self.assertEqual(self.pd.upload_face_crops([self._mat_chuan()]), [])


class TestKhungSachDiHetDuongOng(unittest.TestCase):
    """Ảnh mặt phải cắt từ khung SẠCH, không phải khung đã vẽ khung/tên đè lên.

    Lỗi thật: multy_task_model vẽ chú thích thẳng lên khung của người gọi, nên
    mọi ảnh mặt cắt ra đều dính đường viền và dòng chữ tên. Sửa xong ở phần mô
    hình rồi vẫn chưa đủ: assign_unknown_ids dựng lại dict đầu ra chỉ với
    "image" và "person_infos", âm thầm đánh rơi khoá "clean" ở giữa đường —
    person_data lùi về ảnh đã vẽ mà không báo gì.
    """

    def _khung(self):
        import numpy as np
        ve = np.full((480, 640, 3), 200, dtype=np.uint8)     # coi như đã vẽ đè
        sach = np.full((480, 640, 3), 50, dtype=np.uint8)    # khung gốc
        return ve, sach

    def test_assign_unknown_ids_giu_lai_khung_sach(self):
        from modules.storage.id_assignment import assign_unknown_ids
        ve, sach = self._khung()
        ra = assign_unknown_ids([{
            "image": ve, "clean": sach,
            "person_infos": [{"name": "Unknown", "person_box": [10, 10, 100, 200],
                              "face_box": [20, 20, 90, 110], "score": 0.8, "settled": True}],
        }])
        self.assertIn("clean", ra[0], "khoá 'clean' bị đánh rơi giữa đường ống")
        self.assertEqual(int(ra[0]["clean"][0, 0, 0]), 50)

    def test_anh_cat_ra_lay_tu_khung_sach(self):
        from modules.storage.id_assignment import assign_unknown_ids
        from modules.storage import person_data
        ve, sach = self._khung()
        khung = assign_unknown_ids([{
            "image": ve, "clean": sach,
            "person_infos": [{"name": "Unknown", "person_box": [10, 10, 100, 200],
                              "face_box": [100, 100, 200, 220], "score": 0.8, "settled": True,
                              "timestamp": "2026-08-27T04:00:00+00:00", "action": "stand"}],
        }])
        # group_unique_actions_by_person cần timestamp/action nằm trong person_infos.
        gom = person_data.group_unique_actions_by_person(khung)
        faces = gom["Unknown"][0]["faces"]
        self.assertTrue(faces, "phải có ứng viên khuôn mặt để cắt")
        self.assertEqual(int(faces[0]["image"][0, 0, 0]), 50,
                         "ảnh cắt phải lấy từ khung sạch, không phải khung đã vẽ")
