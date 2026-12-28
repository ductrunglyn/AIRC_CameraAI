#!/usr/bin/env python3
"""Đánh giá chất lượng + độ trễ + bộ nhớ của từng cấu hình trên CÙNG bộ thử.

  python scripts/kpi/danh-gia.py                       # goc, do320, int8, int8_do320
  python scripts/kpi/danh-gia.py goc int8 --luong 1    # chọn cấu hình, ép 1 luồng

Nhãn thật: lấy từ state/bo_thu/nhan.json (người đã xác nhận). Ảnh chưa được xác
nhận thì dùng nhãn ĐỀ XUẤT của hệ thống và kết quả bị đánh dấu "NHÃN TẠM" — chỉ để
xem trước, không dùng làm số báo cáo KPI.

Mỗi cấu hình chạy trong một TIẾN TRÌNH RIÊNG để số đo bộ nhớ không lẫn nhau.

QUAN TRỌNG (KPI 8): số đo độ trễ ở đây là của MÁY ĐANG CHẠY script. KPI 8 chỉ
được ghi đạt từ số đo trên chính điện thoại đã chốt — bảng này dùng để chọn cấu
hình và kiểm chất lượng (chất lượng không phụ thuộc thiết bị), không thay số đo
độ trễ trên điện thoại.

Kết quả ghi ra state/bo_thu/ket-qua/<thời gian>.{md,json}.
"""
import argparse
import json
import os
import platform
import resource
import subprocess
import sys
import time

import cv2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402

MAC_DINH = ["goc", "do320", "int8", "int8_do320"]
LAM_NONG = 10


def nhan_that():
    """{id: nhãn} và cờ "đã xác nhận đủ chưa"."""
    m = B.doc_json(B.MANIFEST)
    if not m:
        raise SystemExit("Chưa có bộ thử. Chạy: scripts/kpi/tao-bo-thu.py")
    da = (B.doc_json(B.NHAN, {}) or {}).get("nhan", {})
    # Ca regression R28 so với mốc 30/11 đo bằng nhãn TẠM: phải chấm lại đúng bằng nhãn
    # tạm, nếu không người xác nhận sửa vài nhãn là ca hỏng dù mô hình không đổi.
    if os.environ.get("BO_THU_NHAN_TAM") == "1":
        da = {}
    out, tam = {}, 0
    for it in m["anh"]:
        if it["id"] in da:
            out[it["id"]] = da[it["id"]]["label"]
        else:
            out[it["id"]] = it["de_xuat"]
            tam += 1
    return m["anh"], out, tam


def chay_mot(ten, luong):
    """Chạy MỘT cấu hình (trong tiến trình con). In JSON ra stdout."""
    ch = B.cau_hinh(ten)
    t0 = time.perf_counter()
    may = B.BoMay(ch, luong)
    ten_kho, tam = B.dung_kho(may)
    t_kho = time.perf_counter() - t0
    anh, nhan, so_tam = nhan_that()

    cap, ms, ms_do, ms_nd, khong_mat = [], [], [], [], 0
    for i, it in enumerate(anh):
        t = nhan[it["id"]]
        if t == B.BO_QUA:
            continue
        img = cv2.imread(os.path.join(B.THU_MUC, it["file"]))
        if img is None:
            continue
        e, a, b = may.mot_anh(img)
        if i >= LAM_NONG:
            ms.append(a + b)
            ms_do.append(a)
            if e is not None:
                ms_nd.append(b)
        if e is None:
            khong_mat += 1
            du = None
        else:
            du, _diem = B.so_khop(ten_kho, tam, e)
        that = t if (t == B.NGUOI_LA or t in ten_kho) else B.NGUOI_LA
        cap.append((that, du))

    cs = B.chi_so(cap)
    kq = {
        "cau_hinh": ten, "mo_ta": ch["mo_ta"], "det_size": ch["det_size"],
        "dung_luong_mb": round((os.path.getsize(ch["det"]) + os.path.getsize(ch["rec"])) / 1e6, 2),
        "nguoi_trong_kho": len(ten_kho), "khong_thay_mat": khong_mat, "nhan_tam": so_tam,
        **{k: (round(v, 4) if isinstance(v, float) else v) for k, v in cs.items()},
        "p50_ms": round(B.phan_vi(ms, 0.5), 2), "p95_ms": round(B.phan_vi(ms, 0.95), 2),
        "p95_do_ms": round(B.phan_vi(ms_do, 0.95), 2), "p95_nhan_dien_ms": round(B.phan_vi(ms_nd, 0.95), 2),
        "anh_moi_giay": round(1000.0 / B.phan_vi(ms, 0.5), 1) if ms else 0,
        # macOS trả ru_maxrss theo BYTE, Linux theo KB.
        "bo_nho_dinh_mb": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
                                / (1e6 if sys.platform == "darwin" else 1e3), 1),
        "giay_dung_kho": round(t_kho, 1),
    }
    print("@@KQ@@" + json.dumps(kq, ensure_ascii=False))


def bang(ds, goc):
    def pct(x):
        return f"{x * 100:.1f}%"

    dong = ["| Cấu hình | Precision | Recall | Nhận nhầm người lạ | p50 (ms) | p95 (ms) | Ảnh/giây | Bộ nhớ đỉnh (MB) | Mô hình (MB) |",
            "|---|---|---|---|---|---|---|---|---|"]
    for k in ds:
        dong.append(f"| {k['mo_ta']} | {pct(k['precision'])} | {pct(k['recall'])} | {pct(k['nhan_nham_nguoi_la'])} "
                    f"| {k['p50_ms']} | {k['p95_ms']} | {k['anh_moi_giay']} | {k['bo_nho_dinh_mb']} | {k['dung_luong_mb']} |")
    if goc:
        dong += ["", "So với cấu hình gốc (KPI 8: p95 giảm ≥ 20%, chất lượng giảm ≤ 2 điểm %):", "",
                 "| Cấu hình | p95 thay đổi | Precision (điểm %) | Recall (điểm %) | F1 (điểm %) | Đạt trên máy này? |",
                 "|---|---|---|---|---|---|"]
        for k in ds:
            if k is goc:
                continue
            d95 = (k["p95_ms"] - goc["p95_ms"]) / goc["p95_ms"] * 100
            dp = (k["precision"] - goc["precision"]) * 100
            dr = (k["recall"] - goc["recall"]) * 100
            df = (k["f1"] - goc["f1"]) * 100
            dat = d95 <= -20 and min(dp, dr) >= -2
            dong.append(f"| {k['mo_ta']} | {d95:+.1f}% | {dp:+.1f} | {dr:+.1f} | {df:+.1f} | {'có' if dat else 'không'} |")
    return "\n".join(dong)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cau_hinh", nargs="*", default=MAC_DINH)
    ap.add_argument("--luong", type=int, default=0, help="số luồng CPU cho mỗi mô hình (0 = mặc định)")
    ap.add_argument("--mot", help=argparse.SUPPRESS)
    a = ap.parse_args()
    if a.mot:
        return chay_mot(a.mot, a.luong or None)

    ds = []
    for ten in a.cau_hinh:
        print(f"→ {ten}…", flush=True)
        r = subprocess.run([sys.executable, __file__, "--mot", ten, "--luong", str(a.luong)],
                           capture_output=True, text=True)
        dong = [x for x in r.stdout.splitlines() if x.startswith("@@KQ@@")]
        if r.returncode or not dong:
            print(f"   lỗi: {(r.stderr or r.stdout).strip()[-400:]}")
            continue
        ds.append(json.loads(dong[0][6:]))
    if not ds:
        raise SystemExit("Không cấu hình nào chạy được.")

    goc = next((k for k in ds if k["cau_hinh"] == "goc"), None)
    may = f"{platform.node()} · {platform.machine()} · {platform.platform()}"
    tam = ds[0]["nhan_tam"]
    tieu_de = [f"# Kết quả đánh giá bộ thử — {time.strftime('%d/%m/%Y %H:%M')}", "",
               f"- Máy đo: {may}" + (f", {a.luong} luồng" if a.luong else ""),
               f"- Bộ thử: {ds[0]['anh']} ảnh ({ds[0]['nguoi_quen']} ảnh người có trong kho, {ds[0]['nguoi_la']} ảnh người lạ); "
               f"kho {ds[0]['nguoi_trong_kho']} người, tính lại bằng đúng mô hình của từng cấu hình",
               ("- **NHÃN TẠM:** " + f"{tam} ảnh chưa được người xác nhận — dùng nhãn đề xuất của hệ thống. "
                "Chưa dùng làm số báo cáo.") if tam else "- Nhãn: đã được người xác nhận toàn bộ.",
               "- Độ trễ = dò mặt + tính đặc trưng cho một ảnh. **Số đo trên máy này không dùng để ghi đạt KPI 8** "
               "(KPI 8 yêu cầu đo trên chính điện thoại đã chốt).", ""]
    md = "\n".join(tieu_de) + bang(ds, goc) + "\n"
    print("\n" + md)
    thu_muc = os.path.join(B.THU_MUC, "ket-qua")
    os.makedirs(thu_muc, exist_ok=True)
    tep = os.path.join(thu_muc, time.strftime("%Y%m%d-%H%M"))
    with open(tep + ".md", "w", encoding="utf-8") as f:
        f.write(md)
    B.ghi_json(tep + ".json", {"may": may, "luong": a.luong, "ket_qua": ds})
    print(f"Đã ghi {tep}.md")


if __name__ == "__main__":
    main()
