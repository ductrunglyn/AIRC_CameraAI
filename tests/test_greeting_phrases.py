"""Kiểm thử phần ĐA DẠNG của lời chào: kho câu, chống lặp, hoàn cảnh gặp, ngày lễ.

Vì sao có bộ này: tới 29/12/2026, 3.121 câu chào thật chỉ xoay quanh vài mẫu, một
phần tư số lời chào khách là đúng một câu "Hello, welcome!".

Chạy:  python -m unittest discover -s tests -p test_greeting_phrases.py
"""

import collections
import datetime
import json
import os
import re
import string
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage import greeting  # noqa: E402
from modules.storage import greeting_phrases as phrases  # noqa: E402
from test_greeting_batch import NGUOI, GreetingTestBase  # noqa: E402

THUONG = datetime.datetime(2026, 9, 15, 9, 0)     # thứ Ba, không dịp gì
NAM, CO, BAN = NGUOI["nguyen van trung"], NGUOI["le thi lan"], NGUOI["tran van son"]


def _moi_cau(nut):
    """Mọi chuỗi trong một cấu trúc dict/list lồng nhau."""
    if isinstance(nut, str):
        yield nut
    elif isinstance(nut, dict):
        for v in nut.values():
            yield from _moi_cau(v)
    elif isinstance(nut, (list, tuple)):
        for v in nut:
            yield from _moi_cau(v)


class Goc(GreetingTestBase):
    def setUp(self):
        super().setUp()
        greeting._dung_luc.clear()
        greeting._nguoi_da_nghe.clear()


class TestKhoCau(unittest.TestCase):
    """Người sau thêm câu mà gõ sai chỗ trống thì phải biết ở đây, không phải ở loa."""

    MO_DAU = [phrases.OPENERS, phrases.OPENERS_NO_NAME, phrases.OPENERS_GROUP]
    VE_SAU = [phrases.TAILS_ANY, phrases.TAILS_PERIOD, phrases.TAILS_KNOWN, phrases.TAILS_WEEKDAY,
              phrases.TAILS_AGAIN, phrases.TAILS_GUEST, phrases.TAILS_GROUP, phrases.OCCASION_TET["truoc"],
              phrases.OCCASION_TET["sau"]]

    def _cho_trong(self, cau):
        return {t for _, t, _, _ in string.Formatter().parse(cau) if t is not None}

    def test_cho_trong_dung(self):
        for kho in self.MO_DAU + self.VE_SAU + [{"vi": d["vi"], "en": d["en"]} for d in phrases.OCCASIONS]:
            for lang in ("vi", "en"):
                for cau in _moi_cau(kho[lang]):
                    duoc = {"greet", "who", "h"} if lang == "vi" else {"greet", "who"}
                    self.assertLessEqual(self._cho_trong(cau), duoc, cau)
                    self.assertIn(cau.strip()[-1], ".!", f"thiếu dấu kết câu: {cau}")
        for cau in _moi_cau(phrases.OPENERS_FORMAL_VI):
            self.assertLessEqual(self._cho_trong(cau), {"greet", "who", "h"}, cau)

    def test_ve_sau_khong_goi_ten(self):
        for kho in self.VE_SAU:
            for cau in _moi_cau(kho):
                self.assertNotIn("{who}", cau)

    def test_mo_dau_co_ten_thi_phai_doc_ten(self):
        for kho in (phrases.OPENERS, phrases.OPENERS_GROUP, phrases.OPENERS_FORMAL_VI):
            for cau in _moi_cau(kho):
                self.assertIn("{who}", cau, "chào người quen mà không gọi tên")
        for cau in _moi_cau(phrases.OPENERS_NO_NAME):
            self.assertNotIn("{who}", cau, "người lạ không có tên để đọc")

    def test_hai_thu_tieng_du_hoan_canh(self):
        self.assertEqual(set(phrases.OPENERS["vi"]), set(phrases.OPENERS["en"]))
        self.assertEqual(set(phrases.OPENERS["vi"]), set(phrases.OPENERS_FORMAL_VI))


class TestKhongLap(Goc):
    def test_khach_nghe_nhieu_cau_khac_nhau(self):
        for lang in ("vi", "en"):
            cau = [greeting.build_greeting(None, lang, THUONG) for _ in range(200)]
            self.assertGreater(len(set(cau)), 60, lang)      # kho cũ: tối đa 11
            nhieu_nhat = collections.Counter(cau).most_common(1)[0]
            self.assertLessEqual(nhieu_nhat[1], 24, f"một câu chiếm quá nhiều: {nhieu_nhat}")

    def test_khong_hai_cau_lien_nhau_giong_nhau(self):
        for lang in ("vi", "en"):
            for nguoi in (None, NAM, CO):
                cau = [greeting.build_greeting(nguoi, lang, THUONG, nguoi and "gap_lai") for _ in range(100)]
                self.assertFalse([a for a, b in zip(cau, cau[1:]) if a == b], (lang, nguoi))

    def test_hai_nguoi_lien_nhau_khong_nghe_cung_ve_sau(self):
        """Người đứng cạnh loa nghe câu chào của mọi người, không chỉ của mình."""
        truoc = None
        for i in range(60):
            nguoi = (NAM, BAN)[i % 2]
            cau = greeting.build_greeting(nguoi, "en", THUONG, "dau_ngay")
            duoi = cau.split(nguoi["full_name"], 1)[1]
            if len(duoi) > 2:
                self.assertNotEqual(duoi, truoc)
            truoc = duoi


class TestDoDai(Goc):
    def test_mo_dau_dai_thi_khong_them_ve_sau(self):
        """Người ta vừa đi vừa nghe: ngày thường không quá 100 chữ cái (đo: ~6,3 giây)."""
        for lang in ("vi", "en"):
            for nguoi in (None, NAM, CO):
                for hc in ("dau_ngay", "gap_lai", "lau_ngay"):
                    for _ in range(60):
                        cau = greeting.build_greeting(nguoi, lang, THUONG, nguoi and hc)
                        self.assertLessEqual(len(cau), 100, cau)

    def test_khach_van_co_ve_sau(self):
        """Lỗi lúc làm 29/12/2026: giới hạn độ dài cắt luôn vế sau của lời chào khách."""
        for lang in ("vi", "en"):
            mo_dau = set(phrases.OPENERS_NO_NAME[lang]["nguoi_la"])
            greet = greeting.GREET_PHRASE[lang]["morning"]
            tron = {m.format(greet=greet, h="bạn") for m in mo_dau}
            cau = [greeting.build_greeting(None, lang, THUONG) for _ in range(200)]
            co_duoi = {m for m in tron for c in cau if c.startswith(m + " ")}
            self.assertEqual(co_duoi, tron, "mở đầu nào cũng phải có lúc kèm vế sau")


class TestHoanCanh(Goc):
    def _dat(self, nguoi, cach_ngay):
        luc = THUONG - datetime.timedelta(days=cach_ngay)
        greeting._so_gap[greeting._norm(nguoi["full_name"])] = luc.timestamp()

    def test_phan_biet_hoan_canh(self):
        self.assertEqual(greeting._hoan_canh(NAM, THUONG), "dau_ngay", "chưa từng chào")
        for ngay, dung in ((0, "gap_lai"), (1, "dau_ngay"), (6, "dau_ngay"), (7, "lau_ngay")):
            self._dat(NAM, ngay)
            self.assertEqual(greeting._hoan_canh(NAM, THUONG), dung, ngay)

    def test_chao_xong_thi_lan_sau_la_gap_lai(self):
        self.assertEqual(greeting._hoan_canh(NAM), "dau_ngay")
        greeting._handle_batch(["nguyen van trung"])
        self.assertEqual(greeting._hoan_canh(NAM), "gap_lai")

    def test_khoi_dong_lai_van_nho(self):
        greeting._handle_batch(["nguyen van trung"])
        greeting._so_gap = None          # giả lập tiến trình mới
        self.assertEqual(greeting._hoan_canh(NAM), "gap_lai")

    def test_so_hong_thi_van_chao(self):
        with open(greeting._SO_GAP_PATH, "w") as f:
            f.write("{hỏng")
        greeting._so_gap = None
        self.assertIsNotNone(greeting._handle_batch(["nguyen van trung"]))
        with open(greeting._SO_GAP_PATH, encoding="utf-8") as f:
            self.assertIn("nguyen van trung", json.load(f))

    def test_nguoi_la_khong_vao_so(self):
        greeting._handle_batch(["__unknown__"])
        self.assertEqual(greeting._so_gap, {})


class TestXungHoTrangTrong(Goc):
    def test_khong_than_mat_voi_thay_co(self):
        than_mat = [c for kho in (phrases.TAILS_ANY, phrases.TAILS_PERIOD, phrases.TAILS_KNOWN,
                                  phrases.TAILS_WEEKDAY, phrases.TAILS_AGAIN)
                    for c in _moi_cau(kho["vi"]) if "{h}" not in c]
        self.assertTrue(than_mat)
        for gio in (9, 12, 15, 20):
            for hc in ("dau_ngay", "gap_lai", "lau_ngay"):
                for _ in range(60):
                    cau = greeting.build_greeting(CO, "vi", THUONG.replace(hour=gio), hc)
                    self.assertIn("cô ", cau)
                    self.assertFalse([t for t in than_mat if t in cau], cau)
                    self.assertNotIn("Lại gặp", cau)

    def test_kinh_chao_chi_danh_cho_thay_co(self):
        for _ in range(100):
            self.assertNotIn("ính chào", greeting.build_greeting(BAN, "vi", THUONG))

    def test_khach_khong_nghe_cau_danh_cho_nguoi_lam_viec(self):
        for lang in ("vi", "en"):
            rieng = [c.replace("{h}", "bạn") for c in _moi_cau(phrases.TAILS_KNOWN[lang])]
            for gio in (9, 15, 20):
                for _ in range(80):
                    cau = greeting.build_greeting(None, lang, THUONG.replace(hour=gio))
                    self.assertFalse([t for t in rieng if t in cau], cau)


class TestNgayDacBiet(Goc):
    def _dip(self, nam, thang, ngay, nguoi=None):
        return greeting._dip_dac_biet(datetime.date(nam, thang, ngay), nguoi)

    def test_dung_ngay_thi_chac_chan_chuc(self):
        for _ in range(20):
            cau = greeting.build_greeting(NAM, "en", datetime.datetime(2027, 1, 1, 9), "dau_ngay")
            self.assertIn("Happy New Year", cau)

    def test_gap_lai_trong_ngay_le_thi_khong_chuc_lai(self):
        for _ in range(40):
            cau = greeting.build_greeting(NAM, "en", datetime.datetime(2027, 1, 1, 9), "gap_lai")
            self.assertNotIn("New Year", cau)

    def test_ngay_thuong_khong_co_dip(self):
        self.assertIsNone(self._dip(2026, 9, 15))

    def test_ngay_phu_nu_chi_chuc_nu(self):
        for thang, ngay in ((3, 8), (10, 20)):
            self.assertIsNotNone(self._dip(2027, thang, ngay, CO))
            self.assertIsNone(self._dip(2027, thang, ngay, NAM))
            self.assertIsNone(self._dip(2027, thang, ngay, None), "không đoán giới tính người lạ")

    def test_nha_giao_chi_chuc_thay_co(self):
        self.assertIsNotNone(self._dip(2027, 11, 20, CO))
        self.assertIsNone(self._dip(2027, 11, 20, NAM))

    def test_tet_theo_lich_viet_nam(self):
        self.assertIs(self._dip(2027, 1, 30)[0], phrases.OCCASION_TET["truoc"])
        self.assertEqual(self._dip(2027, 2, 6), (phrases.OCCASION_TET["sau"], True))
        self.assertEqual(self._dip(2027, 2, 15), (phrases.OCCASION_TET["sau"], False))
        self.assertIsNone(self._dip(2027, 2, 16))

    def test_nam_chua_khai_tet_thi_im_lang(self):
        self.assertNotIn(2035, phrases.TET)
        self.assertIsNone(self._dip(2035, 2, 8))


class TestNhom(Goc):
    def test_nhom_da_gap_het_thi_chao_gap_lai(self):
        hai = [NAM, CO]
        greeting._ghi_da_gap(hai)
        _, ban = greeting._group_variants(hai)
        self.assertRegex(ban["en"]["text"], r"[Aa]gain|[Bb]ack")

    def test_moi_cau_nhom_deu_du_ten(self):
        for lang in ("vi", "en"):
            for gap_lai in (True, False):
                for _ in range(40):
                    cau = greeting.build_group_greeting([NAM, CO, BAN], lang, THUONG, gap_lai)
                    for ten in ("Trung", "Lan", "Son"):
                        self.assertIn(ten, cau)
                    self.assertFalse(re.search(r"[{}]|  ", cau), cau)


if __name__ == "__main__":
    unittest.main()
