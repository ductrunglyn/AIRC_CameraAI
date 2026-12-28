"""Nhãn hành vi máy AI phát ra phải khớp được tên hành vi trong CSDL.

Trước 2/10/2026 không một lượt xuất hiện nào được gắn hành vi: nhãn thô
"WAVING_2HANDS" đem tìm thẳng nên không khớp "Waving 2 hands".
"""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.storage import person_data as pd  # noqa: E402
from modules.multi_task import config  # noqa: E402


class TestNhanHanhVi(unittest.TestCase):
    def setUp(self):
        pd._cache_hanh_vi.clear()

    def test_moi_nhan_cua_mo_hinh_deu_co_ten(self):
        for nhan in config.LABELS_ACTION.values():
            self.assertTrue(pd.ten_hanh_vi(nhan), nhan)
        self.assertEqual(pd.ten_hanh_vi("WAVING_2HANDS"), "Waving 2 hands")
        self.assertEqual(pd.ten_hanh_vi("CLAPPING_HANDS"), "Clapping hands")

    def test_khong_hanh_dong_thi_khong_tra(self):
        with mock.patch.object(pd.requests, "get") as get:
            self.assertIsNone(pd.get_id_by_behavior_name("http://x", "NoAction"))
            get.assert_not_called()

    def test_tim_trung_ten_va_nho_ket_qua(self):
        r = mock.Mock(status_code=200)
        r.json.return_value = {"data": [{"_id": "b1"}]}
        with mock.patch.object(pd.requests, "get", return_value=r) as get:
            self.assertEqual(pd.get_id_by_behavior_name("http://x", "WAVING_1HAND"), "b1")
            self.assertEqual(pd.get_id_by_behavior_name("http://x", "WAVING_1HAND"), "b1")
            self.assertEqual(get.call_count, 1, "lần hai phải lấy từ bộ nhớ")
            self.assertEqual(get.call_args.kwargs["params"]["behavior_name"], r"^Waving\ 1\ hand$")


if __name__ == "__main__":
    unittest.main()
