#!/usr/bin/env python3
"""Chấm lại một kết quả đo đã lưu theo nhãn ĐÃ XÁC NHẬN (28/12/2026).

Kết quả đo trên thiết bị (state/bo_thu/ket-qua/*.json, chế độ "Đầy đủ") lưu cả dữ
liệu thô: dự đoán của từng ảnh cho từng cấu hình. Độ trễ, RAM là của lần đo; còn
precision/recall chỉ phụ thuộc vào nhãn. Nên khi nhãn được người xác nhận SAU lần
đo, chấm lại từ dữ liệu thô là đủ — không phải đo lại trên thiết bị.

  python scripts/kpi/cham-lai.py state/bo_thu/ket-qua/<tệp>.json
  → ghi <tệp>-nhan-xac-nhan.{md,json} bên cạnh; in số ảnh còn nhãn tạm.
"""
import importlib.util
import os
import sys

DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, DIR)
spec = importlib.util.spec_from_file_location("do_dt", os.path.join(DIR, "do-tren-dien-thoai.py"))
DT = importlib.util.module_from_spec(spec)
spec.loader.exec_module(DT)
B = DT.B


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    nguon = sys.argv[1]
    d = B.doc_json(nguon)
    gui = d["tho"]
    if gui.get("che_do") != "day_du":
        raise SystemExit("Chỉ chấm lại được kết quả chế độ Đầy đủ (có dự đoán từng ảnh).")
    ds, _ = DT.cham(gui)
    md = DT.danh_dau_may_ao(DT.bang_md(ds, gui["thiet_bi"], gui.get("che_do")), gui["thiet_bi"])
    md = md.replace("\n", f"\n- Chấm lại ngày {__import__('time').strftime('%d/%m/%Y %H:%M')} theo nhãn xác nhận "
                          f"trong state/bo_thu/nhan.json, từ dữ liệu thô của {os.path.basename(nguon)}.\n", 1)
    goc = nguon[:-5] if nguon.endswith(".json") else nguon
    with open(goc + "-nhan-xac-nhan.md", "w", encoding="utf-8") as f:
        f.write(md)
    B.ghi_json(goc + "-nhan-xac-nhan.json", {**{k: v for k, v in d.items() if k != "ket_qua"}, "ket_qua": ds})
    tam = ds[0].get("nhan_tam", 0) if ds else 0
    print(md)
    print(f"→ {goc}-nhan-xac-nhan.md (ảnh còn nhãn tạm: {tam})")


if __name__ == "__main__":
    main()
