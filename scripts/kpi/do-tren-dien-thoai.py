#!/usr/bin/env python3
"""Máy chủ cho trang ĐO TRÊN ĐIỆN THOẠI (KPI 8) — ONNX Runtime Web chạy ngay trong
trình duyệt của điện thoại, trên CÙNG bộ thử state/bo_thu với scripts/kpi/danh-gia.py.

Có hai loại máy khách dùng CHUNG các API dưới đây:
  - trang trình duyệt do-tren-dien-thoai.html: ONNX Runtime Web (WASM, 1 luồng);
  - ứng dụng gốc mobile/ (React Native, tháng 12/2026): ONNX Runtime gốc trên
    CPU/XNNPACK/NNAPI/Core ML, có RAM thật của tiến trình. App gửi chuỗi
    thiet_bi.moi_truong, và báo cáo ghi đúng môi trường đó.
Số của hai loại KHÔNG so lẫn với nhau: chỉ so các cấu hình trong cùng một lần đo.

  python scripts/kpi/do-tren-dien-thoai.py            chỉ mở được trên máy này (thử trang)
  python scripts/kpi/do-tren-dien-thoai.py --mang     cho điện thoại cùng mạng LAN vào
  → mở trên điện thoại đường dẫn có ?t=<mã> mà script in ra

QUYỀN RIÊNG TƯ. Trang gửi ảnh khuôn mặt của bộ thử sang điện thoại, nên:
  - mặc định CHỈ nghe trên 127.0.0.1; --mang chỉ dùng khi người phụ trách đồng ý,
    và tắt (Ctrl+C) ngay khi đo xong;
  - mọi yêu cầu phải có mã truy cập ngẫu nhiên;
  - điện thoại KHÔNG nhận tên người: kho khuôn mặt chỉ mang mã nhóm ẩn danh (n00,
    n01...), và chỉ máy này đổi mã nhóm về tên khi chấm điểm;
  - điện thoại chỉ gửi về mã nhóm dự đoán, điểm và thời gian — không gửi vector
    đặc trưng khuôn mặt.

CHẾ ĐỘ LUỒNG KHUNG HÌNH (tháng 12/2026) — đo FPS và ca mất kết nối trên điện thoại.
Máy này phát khung hình, điện thoại chạy TOÀN BỘ đường xử lý trên từng khung (dò mặt
trên cả khung, căn chỉnh và tính đặc trưng cho mọi khuôn mặt), như máy AI làm với camera.
  --nguon video   (mặc định) phát lần lượt các khung của state/bo_thu/video/son_20261110.mp4
                  (1280×720, 674 khung): điện thoại nhận khung kế tiếp ngay khi xin, nên
                  FPS đo được là sức xử lý của điện thoại, không bị tốc độ camera giới hạn.
  --nguon camera  chuyển tiếp camera mạng thật. Chuỗi kết nối đọc từ biến môi trường
                  DO_DT_RTSP (có mật khẩu — KHÔNG truyền qua dòng lệnh, không in ra).
Mất kết nối: điện thoại nhờ máy này cắt nguồn khung giả lập ("đóng" = từ chối ngay,
"treo" = không trả lời), hoặc người đo rút camera thật khi dùng --nguon camera.
Mốc thời gian mất/có lại do máy này ghi; điện thoại đổi về đồng hồ của mình bằng phép
đo lệch giờ (như NTP) trước khi chạy.

Kết quả lưu ở state/bo_thu/ket-qua/dien-thoai-<thời gian>.{md,json}
và dien-thoai-luong-<thời gian>.{md,json} cho chế độ luồng.
"""
import argparse
import html
import importlib.util
import json
import os
import re
import secrets
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp|timeout;7000000|stimeout;7000000")
import cv2  # noqa: E402

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "danh_gia", os.path.join(os.path.dirname(os.path.abspath(__file__)), "danh-gia.py"))
DG = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(DG)

MA = os.environ.get("DO_DT_TOKEN") or secrets.token_urlsafe(12)
TRANG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "do-tren-dien-thoai.html")
GIOI_HAN_GUI = 30 * 1024 * 1024

# Cấu hình đưa lên điện thoại. Mặc định chọn sẵn hai ứng viên (xem
# docs/KPI/Thang-11/BAO-CAO-KPI-2-8-30-11.md, đo 30/11/2026 trên iMac):
#   do320        — ứng viên cho TRÌNH DUYỆT: WASM p95 −29%, recall −1,5 điểm.
#                  Trong WASM, INT8 lại CHẬM hơn FP32 (+31% ở dò 480).
#   int8_do_320  — ứng viên cho ỨNG DỤNG GỐC (ORT trên CPU): p95 −29%, chất lượng
#                  không đổi; trong trình duyệt chỉ −16 đến −17%.
# Hai cấu hình lượng tử hoá cả ArcFace để bỏ chọn vì đã trượt chất lượng (recall −3 đến −4 điểm).
CAU_HINH = [
    ("goc", True, ""),
    ("do384", True, "Giữ 99% mặt đủ cỡ nhận diện trên khung camera thật"),
    ("int8k_do_384", True, "INT8 hiệu chỉnh lại bằng khung thật 28/12"),
    ("int8k_do_320", False, "Mất gần hết mặt nhỏ hơn 50 px"),
    ("do320", False, "Recall giảm 2,1 điểm với nhãn đã xác nhận; mất gần hết mặt nhỏ hơn 50 px"),
    ("int8_do", False, "HỎNG: bỏ sót mặt trên khung camera thật"),
    ("int8_do_320", False, "HỎNG: bỏ sót mặt trên khung camera thật"),
    ("int8", False, "Trượt chất lượng trên iMac"),
    ("int8_do320", False, "Trượt chất lượng trên iMac"),
]


# ---------------------------------------------------------------------------
# Nguồn khung hình cho chế độ luồng
# ---------------------------------------------------------------------------

VIDEO_MAC_DINH = os.path.join(B.THU_MUC, "video", "son_20261110.mp4")
RONG_TOI_DA = 1280          # khung camera lớn hơn thì thu về 1280 ngang như video ghi của hệ thống
CHO_KHUNG_MOI = 1.0         # camera thật: chờ tối đa 1 s cho khung mới hơn khung điện thoại đã có
GIAY_CAT_TOI_DA = 120


def ms():
    return time.time() * 1000.0


def ma_jpeg(frame):
    h, w = frame.shape[:2]
    if w > RONG_TOI_DA:
        frame = cv2.resize(frame, (RONG_TOI_DA, int(h * RONG_TOI_DA / w)), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 90])
    return buf.tobytes() if ok else None


class NguonKhung:
    """Một nguồn khung hình + công tắc cắt giả lập + nhật ký mất / có lại (giờ máy này)."""

    def __init__(self, loai, video=None):
        self.loai = loai
        self.khoa = threading.Condition()
        self.su_kien = []           # [{"t": ms, "loai": "mat"|"co_lai", "ghi_chu": ...}]
        self.cat_kieu, self.cat_den, self.lan_cat = None, 0.0, 0
        self.khung, self.rong, self.cao = [], 0, 0
        self.moi = None             # camera: (stt, jpeg, ms)
        if loai == "video":
            cap = cv2.VideoCapture(video)
            while True:
                ok, f = cap.read()
                if not ok:
                    break
                j = ma_jpeg(f)
                if j:
                    self.khung.append(j)
                    self.cao, self.rong = f.shape[:2]
            cap.release()
            if not self.khung:
                raise SystemExit(f"Không đọc được khung nào từ {video}")
        else:
            self.url = os.environ.get("DO_DT_RTSP", "").strip()
            if not self.url:
                raise SystemExit("--nguon camera cần biến môi trường DO_DT_RTSP (chuỗi kết nối camera).")
            threading.Thread(target=self._doc_camera, daemon=True).start()

    def mo_ta(self):
        return {"nguon": self.loai, "so_khung": len(self.khung) or None, "rong": self.rong, "cao": self.cao}

    def _ghi(self, loai, t, ghi_chu):
        self.su_kien.append({"t": round(t, 1), "loai": loai, "ghi_chu": ghi_chu})

    def _doc_camera(self):
        stt, mat, t_tot = 0, False, ms()
        while True:
            cap = cv2.VideoCapture(self.url, cv2.CAP_FFMPEG)
            while cap.isOpened():
                ok, f = cap.read()
                if not ok:
                    break
                j = ma_jpeg(f)
                if not j:
                    continue
                with self.khoa:
                    stt += 1
                    t_tot = ms()
                    self.cao, self.rong = f.shape[:2]
                    self.moi = (stt, j, t_tot)
                    if mat:
                        self._ghi("co_lai", t_tot, "camera có hình lại")
                        mat = False
                    self.khoa.notify_all()
            cap.release()
            with self.khoa:
                if not mat:
                    # Mốc mất = khung tốt cuối cùng: đó là lúc gần nhất biết chắc camera còn sống.
                    self._ghi("mat", t_tot, "camera không đọc được")
                    mat = True
                self.moi = None
            time.sleep(1.0)

    def cat(self, kieu, giay):
        with self.khoa:
            self.lan_cat += 1
            lan, bd = self.lan_cat, ms()
            self.cat_kieu, self.cat_den = kieu, time.time() + giay
            self._ghi("mat", bd, f"giả lập {kieu} {giay:g} s")
        threading.Timer(giay, self._het_cat, args=(lan,)).start()

    def _het_cat(self, lan):
        with self.khoa:
            if lan != self.lan_cat:
                return
            self.cat_kieu, self.cat_den = None, 0.0
            self._ghi("co_lai", ms(), "hết giả lập")
            self.khoa.notify_all()

    def lay(self, sau):
        """(stt, jpeg) kế tiếp sau khung `sau`, hoặc "dong" / "treo" khi đang mất."""
        with self.khoa:
            kieu = self.cat_kieu if time.time() < self.cat_den else None
            if kieu == "treo":
                # Không trả lời gì cho tới khi hết cắt — như camera mất điện giữa chừng.
                self.khoa.wait_for(lambda: self.cat_kieu is None, timeout=GIAY_CAT_TOI_DA)
                return "treo"
            if kieu == "dong":
                return "dong"
            if self.loai == "video":
                i = (sau + 1) % len(self.khung) if sau >= 0 else 0
                return i, self.khung[i]
            self.khoa.wait_for(lambda: self.moi is not None and self.moi[0] != sau, timeout=CHO_KHUNG_MOI)
            if self.moi is None:
                return "dong"
            return self.moi[0], self.moi[1]


NGUON = None


def mo_hinh():
    """{id: đường dẫn} cho mọi mô hình mà các cấu hình dùng. id = tên tệp, bỏ .onnx."""
    out = {}
    for ten, _, _ in CAU_HINH:
        ch = B.cau_hinh(ten)
        for k in ("det", "rec"):
            out[os.path.basename(ch[k])[:-5]] = ch[k]
    return out


def nhom_an_danh():
    """Tên người trong kho -> mã nhóm ẩn danh, cố định theo thứ tự tên."""
    ten = sorted({it["label"] for it in B.doc_json(B.KHO_JSON)})
    return {t: f"n{i:02d}" for i, t in enumerate(ten)}


def mo_ta_bo_thu():
    anh, nhan, _tam = DG.nhan_that()
    nhom = nhom_an_danh()
    mh = mo_hinh()
    dscau = []
    for ten, mac_dinh, ghi_chu in CAU_HINH:
        ch = B.cau_hinh(ten)
        if not (os.path.exists(ch["det"]) and os.path.exists(ch["rec"])):
            continue
        dscau.append({"ten": ten, "mo_ta": ch["mo_ta"], "det_size": ch["det_size"],
                      "det": os.path.basename(ch["det"])[:-5], "rec": os.path.basename(ch["rec"])[:-5],
                      "mac_dinh": mac_dinh, "ghi_chu": ghi_chu})
    return {
        "cau_hinh": dscau,
        "mo_hinh": {k: {"bytes": os.path.getsize(p)} for k, p in mh.items() if os.path.exists(p)},
        "anh_thu": [{"id": it["id"], "url": "/img/" + it["file"], "stt": i}
                    for i, it in enumerate(anh) if nhan[it["id"]] != B.BO_QUA],
        "kho": [{"url": "/img/" + it["file"], "nhom": nhom[it["label"]]} for it in B.doc_json(B.KHO_JSON)],
        "nguong": B.NGUONG, "cach_biet": B.CACH_BIET, "mau_toi_thieu": B.MAU_TOI_THIEU,
        "lam_nong": DG.LAM_NONG,
        "luong": NGUON.mo_ta() if NGUON else None,
    }


# ---------------------------------------------------------------------------
# Chấm kết quả điện thoại gửi về
# ---------------------------------------------------------------------------

def cham(gui):
    anh, nhan, so_tam = DG.nhan_that()
    ten_theo_nhom = {v: k for k, v in nhom_an_danh().items()}
    mh = mo_hinh()
    ds = []
    for c in gui["cau_hinh"]:
        ch = B.cau_hinh(c["ten"])
        lat = [(float(d), float(r)) for _id, d, r in c["lat"]]
        tong = [d + r for d, r in lat]
        kq = {
            "cau_hinh": c["ten"], "mo_ta": ch["mo_ta"], "det_size": ch["det_size"],
            "dung_luong_mb": round((os.path.getsize(ch["det"]) + os.path.getsize(ch["rec"])) / 1e6, 2),
            "so_anh_do": len(tong),
            "p50_ms": round(B.phan_vi(tong, 0.5), 2), "p95_ms": round(B.phan_vi(tong, 0.95), 2),
            "p95_do_ms": round(B.phan_vi([d for d, _ in lat], 0.95), 2),
            "p95_nhan_dien_ms": round(B.phan_vi([r for _, r in lat if r > 0], 0.95), 2),
            "anh_moi_giay": round(1000.0 / B.phan_vi(tong, 0.5), 1) if tong else 0,
            "heap_js_dinh_mb": c.get("heap_dinh_mb"),
            "khong_thay_mat": c.get("khong_thay_mat"),
            "nhan_tam": so_tam,
        }
        if c.get("du_doan") is not None:
            ten_kho = {ten_theo_nhom[n] for n in c.get("kho_co") or [] if n in ten_theo_nhom}
            cap = []
            for id_, nhom, _diem in c["du_doan"]:
                t = nhan.get(id_)
                if t is None or t == B.BO_QUA:
                    continue
                du = ten_theo_nhom.get(nhom) if nhom else None
                that = t if (t == B.NGUOI_LA or t in ten_kho) else B.NGUOI_LA
                cap.append((that, du))
            cs = B.chi_so(cap)
            kq.update({k: (round(v, 4) if isinstance(v, float) else v) for k, v in cs.items()})
            kq["nguoi_trong_kho"] = len(ten_kho)
        ds.append(kq)
    return ds, mh


def moi_truong(tb):
    """Ứng dụng gốc gửi sẵn chuỗi mô tả; trang trình duyệt thì dựng từ các trường cũ."""
    if tb.get("moi_truong"):
        return f"{tb['moi_truong']}" + (f"; {tb['ung_dung']}" if tb.get("ung_dung") else "") \
            + (f"; RAM máy {tb['ram_gb']} GB" if tb.get("ram_gb") else "")
    return (f"ONNX Runtime Web {tb.get('ort')} (WASM, {tb.get('luong')} luồng"
            + (", có cách ly cross-origin" if tb.get("cach_ly") else "") + f"), {tb.get('nhan_cpu') or '?'} nhân CPU báo về")


def bang_md(ds, tb, che_do):
    goc = next((k for k in ds if k["cau_hinh"] == "goc"), None)
    co_cl = all("precision" in k for k in ds)
    pct = lambda x: f"{x * 100:.1f}%"
    tam = ds[0].get("nhan_tam", 0) if ds else 0
    dong = [
        f"# Đo trên điện thoại — {time.strftime('%d/%m/%Y %H:%M')}", "",
        f"- Thiết bị: **{tb.get('ten')}** — {tb.get('ua')}",
        f"- Môi trường chạy: {moi_truong(tb)}",
        f"- Phạm vi: {'đầy đủ (độ trễ + chất lượng; kho tính lại trên điện thoại)' if che_do == 'day_du' else 'nhanh (chỉ độ trễ)'}",
        "- Độ trễ = dò mặt + tính đặc trưng cho một ảnh thử, bỏ 10 ảnh đầu; các cấu hình chạy xen kẽ trên từng ảnh.",
    ]
    if co_cl:
        dong.append(("- **NHÃN TẠM:** " + f"{tam} ảnh chưa được người xác nhận — số chất lượng chưa dùng làm số báo cáo.")
                    if tam else "- Nhãn: đã được người xác nhận toàn bộ.")
    if tb.get("ram_dinh_mb"):
        dong += [f"- RAM tiến trình app (đỉnh trong lúc đo, mọi cấu hình cùng nạp): **{tb['ram_dinh_mb']} MB**. "
                 "RAM riêng của từng cấu hình: xem chế độ luồng.", ""]
    else:
        dong += ["- Bộ nhớ: trình duyệt không cho đọc bộ nhớ tiến trình. Cột heap JS chỉ có trên Chrome; "
                 "đo bộ nhớ thật bằng công cụ của hệ điều hành (xem hướng dẫn).", ""]
    tieu = "| Cấu hình | " + ("Precision | Recall | Nhận nhầm người lạ | " if co_cl else "") + \
           "p50 (ms) | p95 (ms) | Ảnh/giây | Heap JS đỉnh (MB) | Mô hình (MB) |"
    dong += [tieu, "|" + "---|" * (tieu.count("|") - 1)]
    for k in ds:
        cl = f"{pct(k['precision'])} | {pct(k['recall'])} | {pct(k['nhan_nham_nguoi_la'])} | " if co_cl else ""
        dong.append(f"| {k['mo_ta']} | {cl}{k['p50_ms']} | {k['p95_ms']} | {k['anh_moi_giay']} | "
                    f"{k['heap_js_dinh_mb'] if k['heap_js_dinh_mb'] is not None else '—'} | {k['dung_luong_mb']} |")
    if goc:
        dong += ["", "So với cấu hình gốc trên CÙNG điện thoại (KPI 8: p95 giảm ≥ 20%, chất lượng giảm ≤ 2 điểm %):", "",
                 "| Cấu hình | p95 thay đổi | " + ("Precision (điểm %) | Recall (điểm %) | " if co_cl else "") + "Đạt? |",
                 "|---|---|" + ("---|---|" if co_cl else "") + "---|"]
        for k in ds:
            if k is goc:
                continue
            d95 = (k["p95_ms"] - goc["p95_ms"]) / goc["p95_ms"] * 100 if goc["p95_ms"] else 0
            if co_cl:
                dp = (k["precision"] - goc["precision"]) * 100
                dr = (k["recall"] - goc["recall"]) * 100
                dat = "có" if d95 <= -20 and min(dp, dr) >= -2 else "không"
                if tam and dat == "có":
                    dat = "có (nhãn tạm)"
                dong.append(f"| {k['mo_ta']} | {d95:+.1f}% | {dp:+.1f} | {dr:+.1f} | {dat} |")
            else:
                dong.append(f"| {k['mo_ta']} | {d95:+.1f}% | "
                            f"{'p95 đạt; cần chạy chế độ đầy đủ để kiểm chất lượng' if d95 <= -20 else 'không'} |")
    return "\n".join(dong) + "\n"


# ---------------------------------------------------------------------------
# Chế độ luồng: FPS và mất kết nối
# ---------------------------------------------------------------------------

def la_may_ao(tb):
    """Máy ảo Android tự khai trong tên máy (sdk_gphone…, emulator)."""
    return any(k in str(tb.get("ua", "")).lower() for k in ("sdk_gphone", "emulator", "android sdk built for"))


def danh_dau_may_ao(md, tb):
    """Số đo trên máy ảo phải nhìn là biết: CPU là của máy tính, không phải điện thoại."""
    if not la_may_ao(tb):
        return md
    md = md.replace("trên điện thoại —", "trên MÁY ẢO Android —", 1).replace("CÙNG điện thoại", "CÙNG máy ảo").replace(
        "cùng điện thoại", "cùng máy ảo")
    return md.replace("\n\n", "\n\n- **Máy ảo, không phải điện thoại:** CPU là CPU của máy tính chạy máy ảo. Chỉ dùng "
                      "để so trước–sau trên cùng máy ảo.\n", 1)


def ten_tep(gui, loai=""):
    dau = "thu-mayao-android-" if la_may_ao(gui["thiet_bi"]) else "dien-thoai-"
    return dau + loai + time.strftime("%Y%m%d-%H%M%S")


def hop_le_luong(gui):
    if not isinstance(gui, dict) or not isinstance(gui.get("cau_hinh"), list) or not gui["cau_hinh"]:
        return False
    if not isinstance(gui.get("thiet_bi"), dict) or not str(gui["thiet_bi"].get("ten", "")).strip():
        return False
    ten_hop_le = {c for c, _, _ in CAU_HINH}
    for c in gui["cau_hinh"]:
        if c.get("ten") not in ten_hop_le:
            return False
        for k in ("xu_ly_ms", "cho_ms"):
            if not isinstance(c.get(k), list) or not all(isinstance(x, (int, float)) for x in c[k]):
                return False
    return isinstance(gui.get("mat_ket_noi", []), list)


def tom_luong(gui):
    ds = []
    for c in gui["cau_hinh"]:
        ch = B.cau_hinh(c["ten"])
        xl = [float(x) for x in c["xu_ly_ms"]]
        ds.append({
            "cau_hinh": c["ten"], "mo_ta": ch["mo_ta"], "det_size": ch["det_size"],
            "so_khung": len(xl), "giay": round(float(c.get("giay") or 0), 1),
            "fps": round(len(xl) / float(c["giay"]), 2) if c.get("giay") else 0,
            "xu_ly_p50_ms": round(B.phan_vi(xl, 0.5), 1), "xu_ly_p95_ms": round(B.phan_vi(xl, 0.95), 1),
            "cho_khung_p95_ms": round(B.phan_vi([float(x) for x in c["cho_ms"]], 0.95), 1),
            "mat_moi_khung": round(float(c.get("mat_tb") or 0), 2),
            "loi_tai": int(c.get("loi") or 0),
            "heap_js_dinh_mb": c.get("heap_dinh_mb"),
            "ram_dinh_mb": c.get("ram_dinh_mb"),
        })
    return ds


def bang_md_luong(ds, gui):
    tb, lg = gui["thiet_bi"], gui.get("luong") or {}
    co_ram = any(k.get("ram_dinh_mb") for k in ds)
    bo_nho = (lambda k: k.get("ram_dinh_mb")) if co_ram else (lambda k: k.get("heap_js_dinh_mb"))  # noqa: E731
    mk = gui.get("mat_ket_noi") or []
    f1 = lambda x: "—" if x is None else f"{x / 1000:.1f}"  # noqa: E731
    dong = [
        f"# Đo luồng khung hình trên điện thoại — {time.strftime('%d/%m/%Y %H:%M')}", "",
        f"- Thiết bị: **{tb.get('ten')}** — {tb.get('ua')}",
        f"- Môi trường chạy: {moi_truong(tb)}",
        f"- Nguồn khung: {'video ghi tại Hub, phát khung kế tiếp ngay khi điện thoại xin' if lg.get('nguon') == 'video' else 'camera mạng thật, chuyển tiếp qua máy chủ'}"
        f" ({lg.get('rong')}×{lg.get('cao')})",
        "- Mỗi khung: dò mặt trên cả khung, căn chỉnh và tính đặc trưng cho MỌI khuôn mặt (trường hợp nặng nhất; "
        "máy AI thật bỏ qua tính đặc trưng ở các khung khi vệt bám đã chốt tên).",
        "- FPS = số khung xử lý xong / thời gian đo; khung kế tiếp được tải trước trong lúc xử lý khung hiện tại.",
        f"- Mất kết nối: điện thoại coi là mất khi {gui.get('quy_tac_mat') or '?'}. Mốc mất/có lại do máy chủ ghi, "
        "đổi về đồng hồ điện thoại bằng phép đo lệch giờ"
        + (f" (sai số ±{gui['lech_gio']['rtt_ms'] / 2:.0f} ms)." if gui.get("lech_gio") else "."),
        ("- RAM: RAM tiến trình app (VmRSS) đỉnh trong lúc đo FPS; mỗi cấu hình được nạp riêng."
         if any(c.get("ram_dinh_mb") for c in gui["cau_hinh"])
         else "- Bộ nhớ: đo RAM thật bằng công cụ hệ điều hành; cột heap JS chỉ có trên Chrome."),
        "- **Đọc FPS cùng cột Mặt/khung.** Cấu hình dò ở độ phân giải thấp thấy ít mặt nhỏ hơn nên tính đặc trưng "
        "ít hơn: FPS tăng một phần vì bỏ sót mặt. Trên video Hub (03/12/2026, Python): dò 320 còn thấy 96% mặt "
        "rộng ≥ 50 px (cỡ hệ thống dùng để nhận diện) nhưng chỉ 7% mặt nhỏ hơn.", "",
        "| Cấu hình | Khung đo | FPS | Xử lý p50 (ms) | Xử lý p95 (ms) | Chờ khung p95 (ms) | Mặt/khung | Lỗi tải | "
        + ("RAM đỉnh (MB) |" if co_ram else "Heap JS đỉnh (MB) |"),
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for k in ds:
        dong.append(f"| {k['mo_ta']} | {k['so_khung']} | {k['fps']} | {k['xu_ly_p50_ms']} | {k['xu_ly_p95_ms']} | "
                    f"{k['cho_khung_p95_ms']} | {k['mat_moi_khung']} | {k['loi_tai']} | "
                    f"{bo_nho(k) if bo_nho(k) is not None else '—'} |")
    goc = next((k for k in ds if k["cau_hinh"] == "goc"), None)
    if goc and len(ds) > 1:
        dong += ["", "So với cấu hình gốc trên cùng điện thoại:", "",
                 "| Cấu hình | FPS thay đổi | Xử lý p95 thay đổi |", "|---|---|---|"]
        for k in ds:
            if k is goc or not goc["fps"] or not goc["xu_ly_p95_ms"]:
                continue
            dong.append(f"| {k['mo_ta']} | {(k['fps'] - goc['fps']) / goc['fps'] * 100:+.1f}% | "
                        f"{(k['xu_ly_p95_ms'] - goc['xu_ly_p95_ms']) / goc['xu_ly_p95_ms'] * 100:+.1f}% |")
    if mk:
        mo_ta = {c["ten"]: B.cau_hinh(c["ten"])["mo_ta"] for c in gui["cau_hinh"]}
        dong += ["", "Mất kết nối:", "",
                 "| Cấu hình | Kiểu | Mất (s) | Phát hiện (s) | Có hình lại (s) | Lỗi tải trong lúc mất | Trang chạy tiếp? |",
                 "|---|---|---|---|---|---|---|"]
        for m in mk:
            kieu = {"dong": "đóng (giả lập)", "treo": "treo (giả lập)", "that": "camera thật"}.get(m.get("kieu"), m.get("kieu"))
            dong.append(f"| {mo_ta.get(m.get('cau_hinh'), m.get('cau_hinh'))} | {kieu} | {f1(m.get('mat_ms'))} | "
                        f"{f1(m.get('phat_hien_ms'))} | {f1(m.get('phuc_hoi_ms'))} | {m.get('loi_tai', '—')} | "
                        f"{'có' if m.get('chay_tiep') else '**không**'} |")
    return "\n".join(dong) + "\n"


def md_sang_html(md):
    """Đủ dùng cho bảng kết quả: dòng '|...|' thành bảng, còn lại thành đoạn."""
    out, bang = [], []

    def xa():
        if bang:
            rows = [r for r in bang if not re.fullmatch(r"\|(-+\|)+", r)]
            cells = [[html.escape(c.strip()).replace("**", "") for c in r.strip("|").split("|")] for r in rows]
            h = "<div class='cuon'><table><tr>" + "".join(f"<th>{c}</th>" for c in cells[0]) + "</tr>"
            h += "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in cells[1:])
            out.append(h + "</table></div>")
            bang.clear()

    for d in md.splitlines():
        if d.startswith("|"):
            bang.append(d)
            continue
        xa()
        if d.startswith("# "):
            out.append(f"<p><b>{html.escape(d[2:])}</b></p>")
        elif d.strip():
            out.append(f"<p style='font-size:13px;margin:4px 0'>{html.escape(d.lstrip('- ')).replace('**', '')}</p>")
    xa()
    return "".join(out)


def hop_le(gui):
    if not isinstance(gui, dict) or not isinstance(gui.get("cau_hinh"), list) or not gui["cau_hinh"]:
        return False
    if not isinstance(gui.get("thiet_bi"), dict) or not str(gui["thiet_bi"].get("ten", "")).strip():
        return False
    ten_hop_le = {c for c, _, _ in CAU_HINH}
    for c in gui["cau_hinh"]:
        if c.get("ten") not in ten_hop_le or not isinstance(c.get("lat"), list):
            return False
        if any(not (isinstance(x, list) and len(x) == 3) for x in c["lat"]):
            return False
        if c.get("du_doan") is not None and not isinstance(c["du_doan"], list):
            return False
    return True


class XuLy(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _ok(self):
        u = urlparse(self.path)
        if not secrets.compare_digest(parse_qs(u.query).get("t", [""])[0], MA):
            self.send_error(403, "Forbidden: wrong or missing token")   # ASCII: dòng trạng thái là latin-1
            return None
        return u

    def _gui(self, ma, kieu, noi_dung):
        self.send_response(ma)
        self.send_header("Content-Type", kieu)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(noi_dung)))
        self.end_headers()
        self.wfile.write(noi_dung)

    def do_GET(self):
        u = self._ok()
        if not u:
            return
        p = unquote(u.path)
        if p == "/":
            with open(TRANG, "rb") as f:
                return self._gui(200, "text/html; charset=utf-8", f.read())
        if p == "/api/bo-thu":
            return self._gui(200, "application/json", json.dumps(mo_ta_bo_thu(), ensure_ascii=False).encode())
        if p == "/api/gio":
            return self._gui(200, "application/json", json.dumps({"t": ms()}).encode())
        if p == "/api/su-kien":
            if not NGUON:
                return self.send_error(404)
            return self._gui(200, "application/json", json.dumps(NGUON.su_kien).encode())
        if p == "/api/khung":
            if not NGUON:
                return self.send_error(404)
            try:
                sau = int(parse_qs(u.query).get("sau", ["-1"])[0])
            except ValueError:
                sau = -1
            r = NGUON.lay(sau)
            if isinstance(r, str):
                try:
                    return self.send_error(503, "Camera offline")
                except OSError:
                    return None     # điện thoại đã bỏ chờ (treo)
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Khung", str(r[0]))
            self.send_header("Content-Length", str(len(r[1])))
            self.end_headers()
            try:
                self.wfile.write(r[1])
            except OSError:
                pass
            return None
        if p.startswith("/m/"):
            duong = mo_hinh().get(p[3:])
            if not duong or not os.path.isfile(duong):
                return self.send_error(404)
            with open(duong, "rb") as f:
                return self._gui(200, "application/octet-stream", f.read())
        if p.startswith("/img/"):
            rel = os.path.normpath(p[5:])
            if rel.startswith("..") or not (rel.startswith("anh/") or rel.startswith("kho/")):
                return self.send_error(404)
            duong = os.path.join(B.THU_MUC, rel)
            if not os.path.isfile(duong):
                return self.send_error(404)
            with open(duong, "rb") as f:
                return self._gui(200, "image/jpeg", f.read())
        self.send_error(404)

    def do_POST(self):
        u = self._ok()
        if not u:
            return
        if u.path not in ("/api/ket-qua", "/api/ket-qua-luong", "/api/cat"):
            return self.send_error(404)
        n = int(self.headers.get("Content-Length", 0))
        if u.path == "/api/cat":
            try:
                yc = json.loads(self.rfile.read(n) if n > 0 else b"{}")
                kieu, giay = yc.get("kieu"), float(yc.get("giay", 0))
            except Exception:
                return self.send_error(400)
            if not NGUON or kieu not in ("dong", "treo") or not 0 < giay <= GIAY_CAT_TOI_DA:
                return self.send_error(400)
            NGUON.cat(kieu, giay)
            print(f"Giả lập mất kết nối: {kieu} {giay:g} s")
            return self._gui(200, "application/json", b'{"ok":true}')
        if n <= 0 or n > GIOI_HAN_GUI:
            return self.send_error(413)
        try:
            gui = json.loads(self.rfile.read(n))
        except Exception:
            return self.send_error(400)
        if u.path == "/api/ket-qua-luong":
            if not hop_le_luong(gui):
                return self.send_error(400)
            gui["luong"] = NGUON.mo_ta() if NGUON else None
            ds = tom_luong(gui)
            md = danh_dau_may_ao(bang_md_luong(ds, gui), gui["thiet_bi"])
            thu_muc = os.path.join(B.THU_MUC, "ket-qua")
            os.makedirs(thu_muc, exist_ok=True)
            tep = os.path.join(thu_muc, ten_tep(gui, "luong-"))
            with open(tep + ".md", "w", encoding="utf-8") as f:
                f.write(md)
            B.ghi_json(tep + ".json", {"thiet_bi": gui["thiet_bi"], "luong": gui["luong"], "ket_qua": ds,
                                       "mat_ket_noi": gui.get("mat_ket_noi"),
                                       "su_kien_may_chu": NGUON.su_kien if NGUON else [], "tho": gui})
            print(f"Đã nhận kết quả luồng từ '{gui['thiet_bi'].get('ten')}' → {tep}.md")
            print(md)
            return self._gui(200, "application/json", json.dumps(
                {"ok": True, "tep": os.path.relpath(tep, B.GOC) + ".md", "html": md_sang_html(md)},
                ensure_ascii=False).encode())
        if not hop_le(gui):
            return self.send_error(400)
        ds, _ = cham(gui)
        md = danh_dau_may_ao(bang_md(ds, gui["thiet_bi"], gui.get("che_do")), gui["thiet_bi"])
        thu_muc = os.path.join(B.THU_MUC, "ket-qua")
        os.makedirs(thu_muc, exist_ok=True)
        tep = os.path.join(thu_muc, ten_tep(gui))
        with open(tep + ".md", "w", encoding="utf-8") as f:
            f.write(md)
        B.ghi_json(tep + ".json", {"thiet_bi": gui["thiet_bi"], "che_do": gui.get("che_do"),
                                   "bat_dau": gui.get("bat_dau"), "ket_thuc": gui.get("ket_thuc"),
                                   "ket_qua": ds, "tho": gui})
        print(f"Đã nhận kết quả từ '{gui['thiet_bi'].get('ten')}' → {tep}.md")
        print(md)
        rel = os.path.relpath(tep, B.GOC)
        self._gui(200, "application/json",
                  json.dumps({"ok": True, "tep": rel + ".md", "html": md_sang_html(md)}, ensure_ascii=False).encode())


def ip_lan():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cong", type=int, default=8096)
    ap.add_argument("--mang", action="store_true", help="cho điện thoại cùng mạng LAN truy cập")
    ap.add_argument("--nguon", choices=["video", "camera", "khong"], default="video",
                    help="nguồn khung cho chế độ luồng (camera: chuỗi kết nối trong biến DO_DT_RTSP)")
    ap.add_argument("--video", default=VIDEO_MAC_DINH, help=argparse.SUPPRESS)
    a = ap.parse_args()
    global NGUON
    if a.nguon != "khong":
        NGUON = NguonKhung(a.nguon, a.video)
        mt = NGUON.mo_ta()
        print(f"Nguồn khung cho chế độ luồng: {a.nguon}"
              + (f", {mt['so_khung']} khung {mt['rong']}×{mt['cao']}" if a.nguon == "video" else ""))
    if not B.doc_json(B.MANIFEST):
        raise SystemExit("Chưa có bộ thử. Chạy: scripts/kpi/tao-bo-thu.py")
    thieu = [k for k, p in mo_hinh().items() if not os.path.exists(p)]
    if thieu:
        print(f"Chú ý: thiếu mô hình {', '.join(thieu)} — chạy state/venv-kpi/bin/python scripts/kpi/toi-uu-mo-hinh.py")
    sv = ThreadingHTTPServer(("0.0.0.0" if a.mang else "127.0.0.1", a.cong), XuLy)
    if a.mang:
        print(f"Mở trên điện thoại (cùng mạng LAN):  http://{ip_lan()}:{a.cong}/?t={MA}")
    print(f"Trên máy này:                         http://localhost:{a.cong}/?t={MA}")
    print("Ctrl+C để dừng — tắt ngay khi đo xong.")
    try:
        sv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
