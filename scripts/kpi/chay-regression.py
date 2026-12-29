#!/usr/bin/env python3
"""Bộ ca regression của AI Camera (KPI 1, tháng 12/2026): một lệnh ra bảng đạt/không đạt.

Mỗi ca ứng với MỘT lỗi đã thật sự xảy ra khi vận hành (hoặc một ràng buộc phạm vi),
và được kiểm bằng các bài kiểm thử đã viết lúc sửa lỗi đó. Ca nào hỏng nghĩa là lỗi
cũ đã quay lại.

  python scripts/kpi/chay-regression.py              # ca kiểm thử + chất lượng bộ thử (~2 phút)
  python scripts/kpi/chay-regression.py --song       # + kiểm hệ thống đang chạy (chỉ đọc, GET)
  python scripts/kpi/chay-regression.py --day-du     # + giả lập mất kết nối camera mạng (~2 phút nữa)
  python scripts/kpi/chay-regression.py --ca R04 R17 # chỉ chạy vài ca

Báo cáo ghi ra ../Tai-lieu/KPI/Thang-12/regression/regression-<thời gian>.{md,json}.
Báo cáo không chứa ảnh, tên người hay chuỗi kết nối camera.

Ghi chú:
- Ca R28 so chất lượng trên bộ thử 363 ảnh với lần đo gốc ngày 30/11/2026. Nhãn của bộ
  thử chưa được người xác nhận, nên ca này kiểm "kết quả không đổi", KHÔNG phải số
  precision/recall chính thức.
- Ca --song chỉ gửi yêu cầu GET tới hệ thống đang chạy, không bật/tắt gì.
- Số đo ở đây là của máy chạy script. Không dùng thay số đo trên điện thoại (KPI 1).
"""
import argparse
import glob
import json
import os
import platform
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

GOC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KPI = os.path.join(GOC, "scripts", "kpi")
# Tài liệu nội bộ nằm ở ../Tai-lieu (ngoài thư mục mã); máy khác không có thì ghi vào docs/.
_TAI_LIEU = os.path.join(os.path.dirname(GOC), "Tai-lieu")
RA = os.path.join(_TAI_LIEU if os.path.isdir(_TAI_LIEU) else os.path.join(GOC, "docs"), "KPI", "Thang-12", "regression")


def T(tep, *ten):
    """Tên bài kiểm thử Python: T('face_pipeline', 'TestTracker.test_x', 'TestIdentityStore')."""
    return [f"test_{tep}.{t}" for t in ten]


# ma, nhom, ten, loi goc (khi nào, hậu quả), cách kiểm
CA = [
    # ── Nhận diện khuôn mặt ──────────────────────────────────────────────
    dict(ma="R01", nhom="Nhận diện", ten="Tên không nhấp nháy giữa các khung hình",
         goc="08/2026: luồng 3 người đổi tên 40 lần trong 30 khung; một khung xấu lật kết quả đã chốt",
         unit=T("face_pipeline", "TestTracker")),
    dict(ma="R02", nhom="Nhận diện", ten="Kho khuôn mặt không giữ người đã xoá; vector lạ không khớp ai",
         goc="17/08/2026: 6/11 lớp SVM là người đã xoá, hút 31/55 khung → \"lúc đúng, lúc người lạ\"",
         unit=T("face_pipeline", "TestIdentityStore")),
    dict(ma="R03", nhom="Nhận diện", ten="Căn chỉnh khuôn mặt đúng chuẩn ArcFace 112×112",
         goc="08/2026: tái hiện tối thiểu bộ InsightFace; lệch căn chỉnh làm tụt độ tách biệt",
         unit=T("face_pipeline", "TestEngine", "TestFaceQuality")),
    dict(ma="R04", nhom="Nhận diện", ten="Người đi nhanh vẫn là một vệt bám",
         goc="10/11/2026: nối vệt chỉ bằng IoU cắt người đi nhanh thành nhiều vệt một khung → ghi thành người lạ",
         unit=T("track_quality", "NoiVet", "NhanCuoiCuaVet")),
    dict(ma="R05", nhom="Nhận diện", ten="Ảnh mờ/nhỏ không được chốt \"người lạ\"",
         goc="10/11/2026: người quen bị chốt người lạ từ các khung nhoè",
         unit=T("track_quality", "BoPhieu", "ChatLuong")),
    dict(ma="R06", nhom="Nhận diện", ten="Nhận diện lại từng lượt xuất hiện theo ảnh rõ",
         goc="10/11/2026: lượt đã ghi người lạ không được sửa khi có ảnh rõ hơn",
         unit=T("appearance_rematch", "QuyetDinhLuot")),
    dict(ma="R07", nhom="Nhận diện", ten="Tách đúng người khi thêm mặt từ video",
         goc="09/2026: video thêm người lẫn người khác đi ngang; lỗi UnboundLocalError khi gọi hai lần (422)",
         unit=T("face_pipeline", "TestChiGiuMatCuaNguoiCanThem", "TestTachMatTuVideo",
                "TestTenHamTinhDacTrung", "TestKhungDocGiua")),

    # ── Người lạ ─────────────────────────────────────────────────────────
    dict(ma="R08", nhom="Người lạ", ten="Không nối dây chuyền nhiều người vào một mã",
         goc="11/2026: gộp theo tâm cộng dồn làm tâm trôi, 4 người chung một mã người lạ",
         unit=T("stranger_split", "LienKetTrungBinh.test_khong_gop_day_chuyen",
                "SoBoMau.test_nhan_lon_khong_hut_nguoi_khac", "SoBoMau.test_nhan_tron_khong_bi_chuyen_ca_khoi")),
    dict(ma="R09", nhom="Người lạ", ten="Tách một mã chứa hai người, không tách khi mơ hồ",
         goc="11/2026: một mã \"Người lạ N\" chứa hai người khác nhau",
         unit=T("stranger_split", "LienKetTrungBinh.test_tach_hai_nguoi_trong_mot_nhan",
                "LienKetTrungBinh.test_vung_mo_ho_khong_tach")),
    dict(ma="R10", nhom="Người lạ", ten="Sổ người lạ lưu bền qua khởi động lại, gộp đúng",
         goc="10/2026: 205 mã cho khoảng 31 người; khởi động lại thì cấp lại nhãn cũ",
         unit=T("face_pipeline", "TestSoTayNguoiLa", "TestGomNguoiLa.test_gop_hai_nhan_cung_mot_nguoi_giu_nhan_cu",
                "TestGomNguoiLa.test_khong_gop_hai_nguoi_khac_nhau",
                "TestGomNguoiLa.test_luu_va_doc_lai_khong_dung_lai_nhan")
              + T("stranger_split", "SoBoMau.test_nhan_moi_va_luu_doc", "SoBoMau.test_doc_so_kieu_cu")),
    dict(ma="R11", nhom="Người lạ", ten="Người vừa ghi danh được nhận và chào đúng tên",
         goc="29/09/2026: người vừa thêm bị chào là người lạ vì bộ nhớ đệm danh bạ cũ",
         unit=T("face_pipeline", "TestGomNguoiLa.test_chuyen_sang_nguoi_quen_khi_vua_ghi_danh",
                "TestGomNguoiLa.test_giong_nguoi_quen_lung_chung_thi_khong_chuyen")
              + T("greeting_batch", "TestNguoiVuaThem")),
    dict(ma="R12", nhom="Người lạ", ten="Rà soát người lạ: chọn ảnh đúng, nâng thành người cũ",
         goc="10/2026: ảnh mẫu khi nâng người lạ lẫn ảnh người khác và ảnh trùng",
         unit=T("stranger_review", "TestChonMau", "TestChuyenNhan", "TestChaoNguoiCu",
                "TestNhieuAnhChoNguoiLa", "TestBoPhieuVideo")),

    # ── Ảnh và vùng tĩnh ─────────────────────────────────────────────────
    dict(ma="R13", nhom="Phát hiện", ten="Vật cố định (tranh tường) không bị ghi là người",
         goc="09/09/2026: bức tranh trên tường bị nhận là khuôn mặt suốt 4 phút",
         unit=T("vung_tinh", "TestSoTayVungTinh", "TestKhongCoMatThiKhongLuu")),
    dict(ma="R14", nhom="Phát hiện", ten="Ảnh mặt lưu kèm lượt là khuôn mặt thật, rõ nhất",
         goc="09/2026: ảnh đại diện của một người không phải khuôn mặt; ảnh lấy từ khung đã vẽ chữ",
         unit=T("enroll", "TestCatKhuonMat", "TestLuuKhuonMatDaCat", "TestKhungSachDiHetDuongOng")
              + T("best_face", "TestBestFace")),

    # ── Nhiều camera ─────────────────────────────────────────────────────
    dict(ma="R15", nhom="Nhiều camera", ten="Hai camera trùng mã vệt vẫn là hai người",
         goc="10/2026: mã vệt bám trùng giữa hai camera làm bỏ sót lời chào",
         unit=T("greeting_batch", "TestKhongBoSot")),
    dict(ma="R16", nhom="Nhiều camera", ten="Xoá/đổi camera đánh lại mã cả ở máy AI đang chạy",
         goc="02/10/2026: xoá camera làm mã trong DB, video và máy AI lệch nhau",
         unit=T("camera_reconnect", "TestDoiMaCameraDangChay")),
    dict(ma="R17", nhom="Nhiều camera", ten="Cắm/rút webcam: đo lại sơ đồ thiết bị đúng lúc",
         goc="09/2026: OpenCV đánh số camera ngược AVFoundation; cắm thêm webcam làm lệch camera",
         unit=T("camera_hotplug", "TestBomVongLapSuKien", "TestDoLaiKhiDoiThietBi")
              + T("camera_reconnect", "TestThietBiConCam", "TestBangDoThieu", "TestPhieuManh")),

    # ── Mất kết nối ──────────────────────────────────────────────────────
    dict(ma="R18", nhom="Mất kết nối", ten="Camera mạng treo được phát hiện ngay",
         goc="11/2026: camera mạng treo 31,4 s mới bị phát hiện",
         unit=T("camera_reconnect", "TestCameraMang.test_doc_treo_thi_bao_mat_ngay_lan_dau",
                "TestCameraMang.test_mot_lan_hut_sau_khung_cham_khong_bi_coi_la_mat",
                "TestCameraMang.test_nguon_mang_co_tran_thoi_gian")),
    dict(ma="R19", nhom="Mất kết nối", ten="Camera mạng tắt lâu không khởi động lại cả máy AI",
         goc="11/2026: camera mạng tắt 150 s làm nạp lại tiến trình AI, kéo theo mọi camera khác",
         unit=T("camera_reconnect", "TestCameraMang.test_camera_mang_tat_lau_khong_nap_lai_ca_may_ai",
                "TestCameraMang.test_webcam_ket_thi_van_nap_lai_nhu_cu")),
    dict(ma="R20", nhom="Mất kết nối", ten="Giao diện báo đúng trạng thái mất kết nối",
         goc="08/2026: camera đã mất kết nối vẫn hiện \"đang phát\" với khung hình đóng băng",
         unit=T("camera_reconnect", "TestTrangThaiKetNoi")),
    dict(ma="R21", nhom="Mất kết nối", ten="OpenCV hỏng thì nạp lại an toàn, không lặp",
         goc="09/2026: bộ đọc webcam kẹt; sys.exit trong luồng phụ không thoát được tiến trình",
         unit=T("camera_hotplug", "TestNapLaiKhiOpenCVHong")),

    # ── Ghi hình ─────────────────────────────────────────────────────────
    dict(ma="R22", nhom="Ghi hình", ten="Video đúng kích thước, không vượt giới hạn Cloudinary",
         goc="01/10/2026: đoạn 1080p > 100 MB bị Cloudinary từ chối (413), 18 đoạn kẹt lại",
         unit=T("recording", "TestGioiHanCoVideo", "TestMpsWatermark")),
    dict(ma="R23", nhom="Ghi hình", ten="Tải video lỗi không tạo bản ghi rác, không mất đoạn",
         goc="08/2026: tải lên hỏng vẫn tạo bản ghi không có video; mã 204 bị hiểu là lỗi",
         unit=T("recording", "TestUploadInvariant")),

    # ── Chào và ghi danh ─────────────────────────────────────────────────
    dict(ma="R24", nhom="Chào hỏi", ten="Nhiều người đến cùng lúc: một câu chào, không chồng tiếng",
         goc="09/2026: lời chào nhiều người chồng tiếng lên nhau",
         unit=T("greeting_batch", "TestGopNhieuNguoi", "TestNguoiQuenVaNguoiLa", "TestCuaSoGom",
                "TestVungLoa", "TestXungHo", "TestThoiGianChaoLai")
              + T("greeting_phrases", "TestKhoCau", "TestKhongLap", "TestDoDai", "TestHoanCanh",
                  "TestXungHoTrangTrong", "TestNgayDacBiet", "TestNhom")),
    dict(ma="R25", nhom="Ghi danh", ten="Ghi danh tự động: chỉ ở camera chính, cần quản trị viên",
         goc="10/2026: phiên ghi danh mở ở camera không phải camera chính thì nằm im, không báo lý do",
         unit=T("enroll", "TestChanCameraKhongPhaiChinh", "SessionFlow", "TestTuSanSangKhiThayAdmin",
                "TestDuBonGocLaDat", "TestHetHanNhungDuGoc", "Coverage", "PoseRatios", "AdminCheck")),

    # ── Phạm vi ──────────────────────────────────────────────────────────
    dict(ma="R26", nhom="Phạm vi", ten="Phân tích hành vi bị khoá, không bật lại được",
         goc="30/11/2026: phạm vi KPI dừng phân tích hành vi; phải khoá trong mã, không chỉ tắt công tắc",
         unit=T("khoa_hanh_vi", "TestKhoaHanhVi") + T("behavior_labels", "TestNhanHanhVi")),

    # ── Backend và giao diện ─────────────────────────────────────────────
    dict(ma="R27", nhom="Backend/giao diện", ten="Hợp đồng API, email báo cáo, phụ thuộc giao diện",
         goc="09/2026: trang hỏng vì face-api.js 0.20 kéo hai bản tfjs-core; email báo cáo sai định dạng",
         node=["tests/api-contract.test.js", "tests/daily-report.test.js",
               "tests/weekly-report.test.js", "tests/frontend-deps.test.js"]),

    # ── Toàn hệ thống ────────────────────────────────────────────────────
    dict(ma="R28", nhom="Chất lượng", ten="Chất lượng trên bộ thử 363 ảnh không tụt so với lần đo gốc",
         goc="Mốc 30/11/2026 (state/bo_thu/ket-qua/20261130-1142.json, cấu hình gốc)",
         chat_luong=dict(precision=0.9026, recall=0.9026, goi_sai_ten=19, khong_thay_mat=0)),
    dict(ma="R29", nhom="Mất kết nối", ten="Mất kết nối đầu-cuối trên camera giả lập",
         goc="Mốc 30/11/2026: phát hiện ≤ 5,2 s, có hình lại ≤ 3,3 s, không nạp lại cả máy AI",
         mat_ket_noi=dict(phat_hien_s=6.0, phuc_hoi_s=5.0), can="day_du"),
    dict(ma="R30", nhom="Hệ thống đang chạy", ten="Dịch vụ, mô hình, camera và khoá hành vi trên bản đang chạy",
         goc="Kiểm trước demo và trước khi gắn tag release",
         song=True, can="song"),
    dict(ma="R31", nhom="Bảo mật", ten="API khoá theo vai trò, không lộ mật khẩu camera",
         goc="11/12/2026: gần như mọi API mở cho người có link; /cameras/health lộ chuỗi kết nối camera",
         node=["tests/access-policy.test.js"]),
    dict(ma="R32", nhom="Chất lượng", ten="Bộ dò tối ưu vẫn thấy mặt trên khung camera thật",
         goc="28/12/2026: bộ dò INT8 hiệu chỉnh bằng ảnh cắt sẵn đạt bộ thử 363 ảnh nhưng thấy 0% mặt trên khung thật",
         bo_sot=dict(cau_hinh=["do384", "int8k_do_384"], giu_lai=0.95)),
]


def chay_unit(ids):
    py = sys.executable
    # Chạy từ trong tests/: môi trường conda có sẵn một gói tên "tests" trong site-packages,
    # nên "tests.test_x" trỏ nhầm sang gói đó. Mỗi tệp kiểm thử tự thêm thư mục gốc vào sys.path.
    r = subprocess.run([py, "-m", "unittest", "-q", *ids], cwd=os.path.join(GOC, "tests"),
                       capture_output=True, text=True)
    duoi = (r.stderr or "").strip().splitlines()
    tom = next((d for d in reversed(duoi) if d.startswith(("Ran ", "OK", "FAILED"))), "")
    so = next((d for d in duoi if d.startswith("Ran ")), "")
    n = int(so.split()[1]) if so else 0
    loi = "" if r.returncode == 0 else "\n".join(duoi[-25:])
    return r.returncode == 0 and n > 0, f"{n} bài kiểm thử" + ("" if r.returncode == 0 else f" — {tom}"), loi


def chay_node(files):
    r = subprocess.run(["node", "--test", *files], cwd=GOC, capture_output=True, text=True)
    out = r.stdout.splitlines()
    lay = lambda k: next((int(d.split()[-1]) for d in out if d.startswith(f"# {k} ")), 0)  # noqa: E731
    dat, hong = lay("pass"), lay("fail")
    return r.returncode == 0 and dat > 0, f"{dat} đạt, {hong} hỏng", ("" if r.returncode == 0 else "\n".join(out[-30:]))


def chay_chat_luong(moc):
    r = subprocess.run([sys.executable, os.path.join(KPI, "danh-gia.py"), "--mot", "goc"],
                       cwd=GOC, capture_output=True, text=True, env={**os.environ, "BO_THU_NHAN_TAM": "1"})
    dong = [x for x in r.stdout.splitlines() if x.startswith("@@KQ@@")]
    if r.returncode or not dong:
        return False, "không chạy được", (r.stderr or r.stdout)[-1500:]
    k = json.loads(dong[0][6:])
    dp = (k["precision"] - moc["precision"]) * 100
    dr = (k["recall"] - moc["recall"]) * 100
    ok = dp >= -1.0 and dr >= -1.0 and k["goi_sai_ten"] <= moc["goi_sai_ten"] + 2 \
        and k["khong_thay_mat"] <= moc["khong_thay_mat"] + 2
    mo_ta = (f"P {k['precision'] * 100:.1f}% ({dp:+.1f}), R {k['recall'] * 100:.1f}% ({dr:+.1f}), "
             f"gọi sai tên {k['goi_sai_ten']} (mốc {moc['goi_sai_ten']}), nhãn tạm {k['nhan_tam']}/{k['anh']}; "
             f"p95 {k['p95_ms']} ms trên máy này")
    return ok, mo_ta, ""


def chay_mat_ket_noi(nguong):
    truoc = set(glob.glob(os.path.join(GOC, "state", "bo_thu", "ket-qua", "mat-ket-noi-*.json")))
    r = subprocess.run([sys.executable, os.path.join(KPI, "thu-mat-ket-noi.py"), "--lan", "1", "--mat", "10",
                        "--bo-dai"], cwd=GOC, capture_output=True, text=True)
    moi = sorted(set(glob.glob(os.path.join(GOC, "state", "bo_thu", "ket-qua", "mat-ket-noi-*.json"))) - truoc)
    if r.returncode or not moi:
        return False, "không chạy được", (r.stderr or r.stdout)[-1500:]
    d = json.load(open(moi[-1], encoding="utf-8"))
    ds = d.get("ket_qua", [])
    ph = [x.get("phat_hien_s") for x in ds]
    hoi = [x.get("phuc_hoi_s") for x in ds]
    nap = sum(1 for x in ds if x.get("dinh_nap_lai_ca_may_ai"))
    ok = bool(ds) and all(v is not None and v <= nguong["phat_hien_s"] for v in ph) \
        and all(v is not None and v <= nguong["phuc_hoi_s"] for v in hoi) and nap == 0
    f = lambda xs: ", ".join("—" if v is None else f"{v:.1f}" for v in xs)  # noqa: E731
    return ok, f"{len(ds)} lần (đóng, treo): phát hiện {f(ph)} s; có hình lại {f(hoi)} s; nạp lại máy AI {nap}", ""


def chay_bo_sot(nguong):
    mau = os.path.join(GOC, "state", "bo_thu", "ket-qua", "bo-sot-khung-that-*.json")
    truoc = set(glob.glob(mau))
    r = subprocess.run([sys.executable, os.path.join(KPI, "bo-sot-khung-that.py"), "--cach", "4",
                        "--cau-hinh", *nguong["cau_hinh"]], cwd=GOC, capture_output=True, text=True)
    moi = sorted(set(glob.glob(mau)) - truoc)
    if r.returncode or not moi:
        return False, "không chạy được", (r.stderr or r.stdout)[-1500:]
    d = json.load(open(moi[-1], encoding="utf-8"))["tu_50px"]
    ti_le = {c: d[c] / max(1, d["goc"]) for c in nguong["cau_hinh"]}
    ok = d["goc"] >= 20 and all(v >= nguong["giu_lai"] for v in ti_le.values())
    return ok, (f"mặt rộng ≥ 50 px, gốc thấy {d['goc']}: "
                + ", ".join(f"{c} giữ {v * 100:.0f}%" for c, v in ti_le.items()) + f" (cần ≥ {nguong['giu_lai'] * 100:.0f}%)"), ""


def lay_json(url):
    with urllib.request.urlopen(url, timeout=5) as r:
        return r.status, json.loads(r.read().decode("utf-8") or "null")


def chay_song():
    ghi, ok = [], True

    def kiem(dk, mo_ta):
        nonlocal ok
        ok = ok and dk
        ghi.append(("✓ " if dk else "✗ ") + mo_ta)

    try:
        _, h = lay_json("http://127.0.0.1:1102/health")
        kiem(h.get("status") == "ok" and h["checks"]["models"]["ok"] and h["checks"]["redis"]["ok"],
             "máy AI: mô hình và Redis sẵn sàng")
        _, f = lay_json("http://127.0.0.1:1102/features")
        kiem(f["features"].get("action") is False and "action" in f.get("locked", []), "hành vi đang khoá")
        _, c = lay_json("http://127.0.0.1:1102/cameras/running")
        cams = c.get("cameras", [])
        kiem(len(cams) >= 2 and all(x.get("connected") for x in cams), f"{len(cams)} camera đang chạy, đều có kết nối")
        _, s = lay_json("http://127.0.0.1:1102/recognition/stats")
        fps = [x.get("fps", 0) for x in s.get("cameras", [])]
        kiem(bool(fps) and min(fps) >= 3.0, "tốc độ mỗi camera " + ", ".join(f"{v:.1f}" for v in fps) + " khung/giây (≥ 3)")
    except Exception as e:  # noqa: BLE001
        kiem(False, f"máy AI không trả lời: {e}")
    for ten, url in (("backend", "http://127.0.0.1:8081/api/health"), ("giao diện", "http://127.0.0.1:3001/auth/login")):
        try:
            with urllib.request.urlopen(url, timeout=8) as r:
                kiem(r.status == 200, f"{ten} trả 200")
        except Exception as e:  # noqa: BLE001
            kiem(False, f"{ten} không trả lời: {e}")
    return ok, "; ".join(ghi), ""


def thong_tin_ma():
    def g(*a):
        try:
            return subprocess.run(["git", *a], cwd=GOC, capture_output=True, text=True).stdout.strip()
        except OSError:
            return ""
    commit = g("rev-parse", "--short", "HEAD")
    thay = len([d for d in g("status", "--porcelain").splitlines() if d.strip()])
    return f"{g('rev-parse', '--abbrev-ref', 'HEAD')}@{commit}" + (f" + {thay} tệp chưa commit" if thay else "")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--song", action="store_true", help="kiểm thêm hệ thống đang chạy (chỉ GET)")
    ap.add_argument("--day-du", action="store_true", help="chạy thêm giả lập mất kết nối (~2 phút)")
    ap.add_argument("--ca", nargs="*", help="chỉ chạy các ca này, ví dụ R04 R17")
    ap.add_argument("--song-song", type=int, default=3, help="số ca kiểm thử chạy cùng lúc (mặc định 3)")
    ap.add_argument("--khong-ghi", action="store_true", help="không ghi báo cáo ra tệp")
    a = ap.parse_args()

    ds = [c for c in CA if not a.ca or c["ma"] in a.ca]
    ket = []
    t_dau = time.time()

    # Ca kiểm thử (unit, node) độc lập nhau — mỗi ca một tiến trình, dùng thư mục tạm
    # riêng — nên chạy song song. Ca ĐO (R28–R30, R32) vẫn chạy lần lượt sau đó: đo lúc máy
    # đang bận kiểm thử thì số đo sai.
    def kiem_thu(c):
        t0 = time.time()
        return (*(chay_unit(c["unit"]) if "unit" in c else chay_node(c["node"])), time.time() - t0)

    with ThreadPoolExecutor(max(1, a.song_song)) as ex:
        xong = dict(zip([c["ma"] for c in ds if "unit" in c or "node" in c],
                        ex.map(kiem_thu, [c for c in ds if "unit" in c or "node" in c])))
    for c in ds:
        can = c.get("can")
        if (can == "song" and not a.song) or (can == "day_du" and not a.day_du):
            ket.append({**c, "kq": "bỏ qua", "chi_tiet": f"cần --{can.replace('_', '-')}", "loi": "", "giay": 0})
            print(f"  –  {c['ma']} {c['ten']}: bỏ qua (cần --{can.replace('_', '-')})", flush=True)
            continue
        t0 = time.time()
        if c["ma"] in xong:
            ok, ct, loi, giay = xong[c["ma"]]
            t0 = time.time() - giay
        elif "chat_luong" in c:
            ok, ct, loi = chay_chat_luong(c["chat_luong"])
        elif "bo_sot" in c:
            ok, ct, loi = chay_bo_sot(c["bo_sot"])
        elif "mat_ket_noi" in c:
            ok, ct, loi = chay_mat_ket_noi(c["mat_ket_noi"])
        else:
            ok, ct, loi = chay_song()
        giay = time.time() - t0
        ket.append({**c, "kq": "đạt" if ok else "KHÔNG ĐẠT", "chi_tiet": ct, "loi": loi, "giay": round(giay, 1)})
        print(f"  {'✓' if ok else '✗'}  {c['ma']} {c['ten']}: {ct} ({giay:.1f} s)", flush=True)

    dat = sum(1 for k in ket if k["kq"] == "đạt")
    hong = sum(1 for k in ket if k["kq"] == "KHÔNG ĐẠT")
    bo = sum(1 for k in ket if k["kq"] == "bỏ qua")
    so_bai = sum(int(k["chi_tiet"].split()[0]) for k in ket if "unit" in k and k["kq"] != "bỏ qua"
                 and k["chi_tiet"].split()[0].isdigit())
    may = f"{platform.node()} · {platform.machine()} · {platform.platform()}"
    luc = datetime.now()

    md = [f"# Báo cáo regression AI Camera — {luc:%d/%m/%Y %H:%M}", "",
          f"- Mã nguồn: `{thong_tin_ma()}`",
          f"- Máy chạy: {may}; Python {platform.python_version()}",
          f"- Lệnh: `python scripts/kpi/chay-regression.py{' --song' if a.song else ''}{' --day-du' if a.day_du else ''}"
          f"{(' --ca ' + ' '.join(a.ca)) if a.ca else ''}`",
          f"- **Kết quả: {dat} đạt, {hong} không đạt, {bo} bỏ qua** trên {len(ket)} ca; "
          f"{so_bai} bài kiểm thử Python được gọi trong các ca; {time.time() - t_dau:.0f} giây",
          "- Mỗi ca ứng với một lỗi đã xảy ra khi vận hành. Ca không đạt nghĩa là lỗi cũ đã quay lại.",
          "- R28 so với lần đo gốc trên nhãn tạm: kiểm \"kết quả không đổi\", không phải số chất lượng chính thức.",
          "- Số đo thời gian trong báo cáo là của máy chạy script, không thay số đo trên điện thoại.", "",
          "| Mã | Nhóm | Ca | Lỗi gốc | Kết quả | Chi tiết |", "|---|---|---|---|---|---|"]
    for k in ket:
        o = "| " + " | ".join([k["ma"], k["nhom"], k["ten"], k["goc"],
                                f"**{k['kq']}**" if k["kq"] != "đạt" else "đạt", k["chi_tiet"]]).replace("\n", " ") + " |"
        md.append(o)
    loi = [k for k in ket if k["loi"]]
    if loi:
        md += ["", "## Chi tiết ca không đạt", ""]
        for k in loi:
            md += [f"### {k['ma']} {k['ten']}", "", "```", k["loi"].strip(), "```", ""]
    md += ["", "## Cách kiểm của từng ca", "",
           "| Mã | Bài kiểm thử / phép đo |", "|---|---|"]
    for k in ket:
        if "unit" in k:
            cach = ", ".join(f"`{u}`" for u in k["unit"])
        elif "node" in k:
            cach = ", ".join(f"`{n}`" for n in k["node"])
        elif "chat_luong" in k:
            cach = "`scripts/kpi/danh-gia.py --mot goc`: P/R giảm ≤ 1 điểm, gọi sai tên ≤ mốc + 2"
        elif "bo_sot" in k:
            cach = "`scripts/kpi/bo-sot-khung-that.py --cach 4`: giữ ≥ 95% số mặt đủ cỡ nhận diện so với cấu hình gốc"
        elif "mat_ket_noi" in k:
            cach = ("`scripts/kpi/thu-mat-ket-noi.py --lan 1 --mat 10 --bo-dai`: phát hiện ≤ "
                    f"{k['mat_ket_noi']['phat_hien_s']} s, có hình lại ≤ {k['mat_ket_noi']['phuc_hoi_s']} s, không nạp lại máy AI")
        else:
            cach = "GET `/health`, `/features`, `/cameras/running`, `/recognition/stats` (máy AI); `/api/health`; trang đăng nhập"
        md.append(f"| {k['ma']} | {cach} |")
    van_ban = "\n".join(md) + "\n"
    print(f"\n{dat} đạt, {hong} không đạt, {bo} bỏ qua trên {len(ket)} ca.")

    if not a.khong_ghi:
        os.makedirs(RA, exist_ok=True)
        tep = os.path.join(RA, f"regression-{luc:%Y%m%d-%H%M}")
        with open(tep + ".md", "w", encoding="utf-8") as f:
            f.write(van_ban)
        with open(tep + ".json", "w", encoding="utf-8") as f:
            json.dump({"luc": luc.isoformat(timespec="seconds"), "ma_nguon": thong_tin_ma(), "may": may,
                       "dat": dat, "khong_dat": hong, "bo_qua": bo,
                       "ca": [{k2: v for k2, v in k.items() if k2 in ("ma", "nhom", "ten", "goc", "kq", "chi_tiet", "giay")}
                              for k in ket]}, f, ensure_ascii=False, indent=1)
        print(f"Đã ghi {os.path.relpath(tep, GOC)}.md")
    sys.exit(1 if hong else 0)


if __name__ == "__main__":
    main()
