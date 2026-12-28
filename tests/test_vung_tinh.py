"""Sổ tay vùng tĩnh và luật "không có mặt thì không lưu".

Chạy:  python -m unittest tests.test_vung_tinh -v

Mọi con số trong file này lấy từ SỐ ĐO THẬT ngày 9/9/2026, không phải bịa:

    vật cố định (mảng tranh trên tường, video c2a76d, 05:43 sáng, phòng trống)
        276 lần dò / 143.7 giây / lệch tâm 0.023 / khung 57x69 trên ảnh 1920x1080

    người thật (4 video khác cùng bộ camera), các cụm dài nhất
        6 lần / 9.0 giây / lệch tâm 0.193
        5 lần / 3.3 giây / lệch tâm 0.117
        2 lần / 10.2 giây / lệch tâm 0.111
"""

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import numpy as np

from modules.multi_task import static_regions as vt


def _det(x1, y1, x2, y2, sc=0.55):
    """Một mục detections giống hệt thứ SCRFD trả về: (box, kps, score)."""
    return (np.array([x1, y1, x2, y2], dtype=np.float32), None, sc)


KHUNG = (1920, 1080)
# Đúng khung mà mảng tranh trên tường cho ra.
TRANH = (603, 582, 660, 651)


class TestSoTayVungTinh(unittest.TestCase):
    def setUp(self):
        vt._so_tay.clear()
        self.st = vt.SoTay("CAM_TEST")

    def _nuoi(self, so_lan=300, giay=150.0, rung=0.0, box=TRANH):
        """Cho sổ tay xem cùng một chỗ nhiều lần. `rung` là biên độ xê dịch."""
        x1, y1, x2, y2 = box
        # Mốc thời gian phải là thời gian THẬT: lúc đọc lại từ đĩa, sổ tay bỏ mọi
        # chỗ cũ hơn NGAY_CON_HAN ngày, nên một mốc bịa như 1_000_000 (năm 1970)
        # bị vứt và bài kiểm ghi/đọc đỏ vì lý do chẳng liên quan gì tới nó.
        # ...và dòng thời gian giả phải KẾT THÚC ở hiện tại, không phải bắt đầu:
        # để nó chạy vào tương lai thì quan sát tiếp theo (lấy mốc `time.time()`
        # thật) lại nằm TRƯỚC `lan_dau`, khoảng trải co về 0 và đánh dấu tan biến.
        t0 = __import__("time").time() - giay
        for i in range(so_lan):
            d = rung * ((i % 7) - 3) / 3.0
            self.st.loc([_det(x1 + d, y1 + d, x2 + d, y2 + d)], KHUNG,
                        luc=t0 + giay * i / max(1, so_lan - 1))
        return t0 + giay

    def test_vat_dung_im_lau_thi_bi_danh_dau_va_bo(self):
        luc = self._nuoi()
        self.assertEqual(len(self.st.da_danh_dau()), 1, "chỗ đứng im không được đánh dấu")
        giu = self.st.loc([_det(*TRANH)], KHUNG, luc=luc + 1)
        self.assertEqual(giu, [], "khung ở vùng tĩnh vẫn lọt qua")

    def test_nguoi_that_khong_bi_danh_dau(self):
        """Cụm người thật DÀI NHẤT đo được: 6 lần, 9 giây, lệch tâm 0.193.

        Ba điều kiện đều trượt, và trượt xa — đây là chỗ chứng minh ngưỡng không
        sát mép người thật.
        """
        self._nuoi(so_lan=6, giay=9.0, rung=40.0, box=(700, 300, 900, 560))
        self.assertEqual(self.st.da_danh_dau(), [], "người thật bị coi là vật cố định")

    def test_dung_yen_nhung_chua_du_lau_thi_chua_dam_ket_luan(self):
        """Đứng im 60 giây vẫn chưa đủ: ngưỡng là 90."""
        self._nuoi(so_lan=300, giay=60.0)
        self.assertEqual(self.st.da_danh_dau(), [], "mới 60 giây đã kết luận")

    def test_du_lau_nhung_co_nhuc_nhich_thi_khong_bi_danh_dau(self):
        """Xê dịch bằng 0.10 bề ngang khung — vẫn thấp hơn người thật (0.072-0.281)
        nhưng cao hơn vật cố định (0.023). Phải cho qua."""
        bw = TRANH[2] - TRANH[0]
        self._nuoi(so_lan=300, giay=150.0, rung=bw * 0.20)
        self.assertEqual(self.st.da_danh_dau(), [], "chỗ có nhúc nhích vẫn bị đánh dấu")

    def test_mat_to_khong_bao_gio_bi_bo(self):
        """Chốt chặn cuối: mặt chiếm hơn 25% bề ngang khung hình là người đứng
        ngay trước camera, không đời nào là tranh trên tường."""
        to = (100, 100, 100 + int(KHUNG[0] * 0.30), 700)
        luc = self._nuoi(box=to)
        self.assertEqual(len(self.st.da_danh_dau()), 1, "phải đánh dấu được chỗ đó")
        giu = self.st.loc([_det(*to)], KHUNG, luc=luc + 1)
        self.assertEqual(len(giu), 1, "mặt to bị bỏ dù đã có chốt chặn cỡ")

    def test_van_ghi_nhan_ca_khung_da_bo(self):
        """Bỏ rồi vẫn phải ghi nhận, nếu không chỗ đã đánh dấu sẽ tự hết hạn.

        Đây là cái bẫy dễ mắc nhất: lọc xong rồi `return` sớm thì `lan_cuoi`
        đứng yên, sau QUEN_SAU giây chỗ đó bị quên và mảng tranh sống lại.
        """
        luc = self._nuoi()
        cho = self.st.da_danh_dau()[0]
        truoc = cho.so_lan
        self.st.loc([_det(*TRANH)], KHUNG, luc=luc + 5)
        self.assertEqual(cho.so_lan, truoc + 1, "khung bị bỏ không được ghi nhận")
        self.assertEqual(cho.lan_cuoi, luc + 5)

    def test_lau_khong_thay_thi_quen(self):
        """Tranh bị gỡ, camera bị xoay — chỗ cũ phải tự mất, không nằm lại chặn nhầm."""
        luc = self._nuoi()
        self.st.loc([_det(50, 50, 110, 120)], KHUNG, luc=luc + vt.QUEN_SAU + vt.GIAY_GHI + 10)
        self.assertEqual(self.st.da_danh_dau(), [], "chỗ quá hạn vẫn còn trong sổ")

    def test_nguoi_dung_che_cho_do_khong_bi_gan_nham(self):
        """Người đứng sát camera che kín mảng tranh: khung chồng lấn nhưng to gấp
        nhiều lần. Phải là một chỗ MỚI, không phải chỗ đã đánh dấu."""
        self._nuoi()
        nguoi = (500, 450, 800, 850)          # chồng lên tranh, rộng gấp ~5 lần
        giu = self.st.loc([_det(*nguoi)], KHUNG, luc=2_000_000.0)
        self.assertEqual(len(giu), 1, "người đứng che chỗ cố định bị bỏ nhầm")

    def test_ghi_va_doc_lai_giu_nguyen_danh_dau(self):
        """Khởi động lại mà quên hết thì mảng tranh lại được coi là người trong
        90 giây đầu — vừa đủ sinh một bản ghi và một đoạn video rác."""
        vt._so_tay["CAM_TEST"] = self.st
        self._nuoi()
        with tempfile.TemporaryDirectory() as d:
            cu_tep, cu_doc = vt.TEP_LUU, vt._da_doc
            try:
                vt.TEP_LUU = os.path.join(d, "vung_tinh.json")
                vt.ghi_ra_dia()
                self.assertTrue(os.path.exists(vt.TEP_LUU))
                vt._so_tay.clear()
                vt._da_doc = False
                st2 = vt.lay_so_tay("CAM_TEST")
                self.assertEqual(len(st2.da_danh_dau()), 1, "đọc lại mất đánh dấu")
                self.assertEqual(st2.loc([_det(*TRANH)], KHUNG), [])
            finally:
                vt.TEP_LUU, vt._da_doc = cu_tep, cu_doc
                vt._so_tay.clear()

    def test_doc_lai_bo_cho_qua_cu(self):
        import time as _t
        with tempfile.TemporaryDirectory() as d:
            cu_tep, cu_doc = vt.TEP_LUU, vt._da_doc
            try:
                vt.TEP_LUU = os.path.join(d, "vung_tinh.json")
                cu = {"box": [0.3, 0.5, 0.35, 0.6], "so_lan": 500,
                      "lan_dau": 0.0,
                      "lan_cuoi": _t.time() - (vt.NGAY_CON_HAN + 1) * 86400,
                      "tong_x": 0.0, "tong_x2": 0.0, "tong_y": 0.0, "tong_y2": 0.0,
                      "tong_w": 25.0, "tinh": True}
                json.dump({"cameras": {"CAM_TEST": [cu]}}, open(vt.TEP_LUU, "w"))
                vt._so_tay.clear()
                vt._da_doc = False
                st = vt.lay_so_tay("CAM_TEST")
                self.assertEqual(st.cho, [], "chỗ cũ hơn hạn vẫn được đọc lại")
            finally:
                vt.TEP_LUU, vt._da_doc = cu_tep, cu_doc
                vt._so_tay.clear()

    def test_tat_duoc_bang_bien_moi_truong(self):
        cu = vt.BAT
        try:
            vt.BAT = False
            self.assertEqual(len(self.st.loc([_det(*TRANH)], KHUNG)), 1)
        finally:
            vt.BAT = cu


class TestKhongCoMatThiKhongLuu(unittest.TestCase):
    """`dang_luu_duoc` — lưới chặn TRƯỚC khi tốn một byte băng thông nào."""

    def setUp(self):
        from modules.storage import person_data
        self.pd = person_data
        self.img = np.zeros((480, 640, 3), dtype=np.uint8)

    def _mat_chuan(self, box=(100, 100, 200, 220), det=0.85):
        x1, y1, x2, y2 = box
        w, h = x2 - x1, y2 - y1
        kps = np.array([
            [x1 + w * 0.30, y1 + h * 0.38],
            [x1 + w * 0.70, y1 + h * 0.38],
            [x1 + w * 0.50, y1 + h * 0.62],
            [x1 + w * 0.35, y1 + h * 0.83],
            [x1 + w * 0.65, y1 + h * 0.83],
        ], dtype=np.float32)
        return {"image": self.img, "face_box": list(box), "kps": kps,
                "det_score": det, "score": 0.9}

    def test_nguoi_la_khong_co_mat_thi_bo_ca_doan(self):
        """Đúng thứ mảng tranh trên tường sinh ra: "Stranger 1", 3 phút 51 giây,
        không một khuôn mặt nào."""
        nhom = {"Stranger 1": [{"faces": []}]}
        self.assertFalse(self.pd.dang_luu_duoc(nhom))

    def test_nguoi_la_co_mat_day_du_thi_giu(self):
        nhom = {"Stranger 1": [{"faces": [self._mat_chuan()]}]}
        self.assertTrue(self.pd.dang_luu_duoc(nhom))

    def test_nguoi_la_chi_co_mat_hong_thi_bo(self):
        """Khung mặt dính mép khung hình — cắt ra chỉ còn cằm với trần nhà."""
        nhom = {"Stranger 1": [{"faces": [self._mat_chuan(box=(100, -40, 200, 80))]}]}
        self.assertFalse(self.pd.dang_luu_duoc(nhom))

    def test_nguoi_da_nhan_ra_thi_luon_giu(self):
        """Biết là ai thì bản ghi vẫn trả lời được "ai, lúc nào" dù ảnh hỏng."""
        nhom = {"Nguyen Van Trung": [{"faces": []}]}
        self.assertTrue(self.pd.dang_luu_duoc(nhom))

    def test_guest_va_unknown_cung_tinh_la_chua_nhan_ra(self):
        for ten in ("guest_0", "Unknown", "unknown", "Stranger 12"):
            self.assertTrue(self.pd._chua_nhan_ra(ten), ten)
        for ten in ("Do Thi Chung", "Pham Van Son"):
            self.assertFalse(self.pd._chua_nhan_ra(ten), ten)

    def test_mot_nguoi_that_cuu_ca_doan(self):
        """Nhiều người trong một đoạn: chỉ cần MỘT người dùng được là giữ cả đoạn."""
        nhom = {"Stranger 1": [{"faces": []}],
                "Stranger 2": [{"faces": [self._mat_chuan()]}]}
        self.assertTrue(self.pd.dang_luu_duoc(nhom))


if __name__ == "__main__":
    unittest.main(verbosity=2)
