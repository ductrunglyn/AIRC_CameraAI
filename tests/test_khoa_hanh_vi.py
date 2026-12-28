"""Phân tích hành vi đã dừng và KHÔNG được bật lại qua API hay giao diện (KPI 2).

Chạy:  python -m unittest tests.test_khoa_hanh_vi -v
"""
import os
import sys
import unittest
from unittest import mock

import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from modules.multi_task import config  # noqa: E402
from modules.storage import main as sm  # noqa: E402

GOC = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


class TestKhoaHanhVi(unittest.TestCase):
    def setUp(self):
        self._cu = sm.get_ai_features()
        self.addCleanup(lambda: sm.ai_features.update(self._cu))

    def test_dang_khoa(self):
        self.assertTrue(config.PHAN_TICH_HANH_VI_DA_DUNG,
                        "KPI 2: không được tự khôi phục phân tích hành vi")
        self.assertEqual(sm.tinh_nang_bi_khoa(), ["action"])

    def test_bat_hanh_vi_bi_tu_choi_va_khong_doi_gi(self):
        truoc = sm.get_ai_features()
        with self.assertRaises(sm.TinhNangDaKhoa):
            sm.set_ai_features({"action": True, "person": not truoc["person"]})
        self.assertEqual(sm.get_ai_features(), truoc,
                         "yêu cầu bị từ chối thì không được đổi cả các khoá đi kèm")
        self.assertFalse(sm.get_ai_features()["action"])

    def test_cac_cong_tac_khac_van_doi_duoc(self):
        sm.set_ai_features({"person": True, "action": False})
        self.assertTrue(sm.get_ai_features()["person"])
        sm.set_ai_features({"person": False})
        self.assertFalse(sm.get_ai_features()["person"])

    def test_khong_nap_mo_hinh_hanh_vi(self):
        self.assertIsNone(sm.lstm_classifier, "đã khoá thì không nạp LSTM")
        self.assertIsNone(sm.pose_detector, "đã khoá thì không dựng MediaPipe Pose")

    def test_khung_hinh_luon_chay_khong_hanh_vi(self):
        """Dù công tắc trong bộ nhớ bị đặt sai cách nào, khung hình vẫn chạy run_action=False."""
        sm.ai_features["action"] = True          # giả lập bị sửa thẳng vào bộ nhớ
        goi = {}

        def gia(*a, **kw):
            goi.update(kw)
            return a[0], [], [], [], [], [], []

        w = sm.CameraWorker("thu", "0", camera_name="CAM999 - thu")
        with mock.patch.object(sm, "multy_task_model", gia):
            sm.detect_multi_task(np.zeros((10, 10, 3), np.uint8), w)
        self.assertIs(goi.get("run_action"), False)

    def test_api_may_ai_tra_403(self):
        # Gọi thẳng hàm xử lý (env không có httpx cho TestClient). Nhập main.py KHÔNG
        # chạy sự kiện startup, nên không bật camera nào.
        import asyncio
        from fastapi import HTTPException
        import main as app_main

        class Req:
            async def json(self):
                return {"action": True}

        with self.assertRaises(HTTPException) as cm:
            asyncio.run(app_main.features_set(Req()))
        self.assertEqual(cm.exception.status_code, 403)
        self.assertEqual(app_main.features_get()["locked"], ["action"])

    def test_giao_dien_khong_con_cong_tac(self):
        with open(os.path.join(GOC, "frontend", "app", "(main)", "stream", "page.tsx"), encoding="utf-8") as f:
            src = f.read()
        self.assertNotIn("{ key: 'action'", src)

    def test_backend_chan_403(self):
        with open(os.path.join(GOC, "backend", "src", "services", "camera.service.ts"), encoding="utf-8") as f:
            src = f.read()
        self.assertIn("features.action === true", src)
        self.assertIn("ForbiddenError", src)


if __name__ == "__main__":
    unittest.main()
