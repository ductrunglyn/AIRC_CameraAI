#!/usr/bin/env python3
"""Dựng bộ thử CỐ ĐỊNH từ lịch sử xuất hiện thật (xem scripts/kpi/bo_thu.py).

Chọn mẫu (cố định, không ngẫu nhiên — chạy lại ra đúng bộ cũ nếu CSDL không đổi):
  · người quen: mỗi người tối đa 8 lượt, rải đều theo thời gian, mỗi lượt 1 ảnh;
  · người lạ:   mỗi nhãn tối đa 4 lượt, tổng tối đa 160, rải đều theo thời gian.
Nhãn ĐỀ XUẤT là kết luận hiện tại của hệ thống — người phải xác nhận lại bằng
scripts/kpi/gan-nhan.py trước khi dùng làm nhãn thật.

Loại ảnh RÒ RỈ: ảnh thử gần như trùng một ảnh trong kho khuôn mặt (cosine ≥ 0,95)
— "Người cũ N" được huấn luyện từ chính ảnh lịch sử, giữ lại thì đo trên ảnh đã học.

Bộ thử đã có thì KHÔNG ghi đè (bộ thử phải cố định); muốn dựng lại: --lam-lai.

Dùng:  python scripts/kpi/tao-bo-thu.py [--tu 2026-10-01] [--lam-lai]
"""
import argparse
import json
import os
import subprocess
import sys

import cv2
import numpy as np
import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402

MONGO = os.environ.get("MONGO_URL", "mongodb://127.0.0.1:27017/TrienLamDB")
MOI_NGUOI = 8
MOI_NHAN_LA = 4
TONG_LA = 160
RO_RI = 0.95


def mongo(js):
    r = subprocess.run(["mongosh", "--quiet", MONGO, "--eval", js], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(r.stderr)
    return json.loads(r.stdout)


def rai_deu(ds, k):
    if len(ds) <= k:
        return ds
    idx = sorted(set(np.linspace(0, len(ds) - 1, k).round().astype(int).tolist()))
    return [ds[i] for i in idx]


def tai(url, dich):
    if os.path.exists(dich):
        return True
    try:
        r = requests.get(url, timeout=30)
        r.raise_for_status()
        os.makedirs(os.path.dirname(dich), exist_ok=True)
        with open(dich, "wb") as f:
            f.write(r.content)
        return True
    except Exception as e:
        print(f"⚠️ Không tải được {url[-50:]}: {e}")
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tu", default="2026-10-01")
    ap.add_argument("--lam-lai", action="store_true")
    a = ap.parse_args()
    if os.path.exists(B.MANIFEST) and not a.lam_lai:
        raise SystemExit(f"Đã có {B.MANIFEST} — bộ thử phải cố định. Dựng lại: --lam-lai")

    rows = mongo(f'''
const ph = db.people.find({{person_code:{{$in:["UNKNOWN","GUEST"]}}}}).toArray().map(p=>p._id.toString());
const ten = {{}}; db.people.find({{}},{{full_name:1}}).forEach(p=>ten[p._id.toString()]=p.full_name);
const cam = {{}}; db.cameras.find({{}},{{camera_code:1}}).forEach(c=>cam[c._id.toString()]=c.camera_code);
const vcam = {{}};
const out = [];
db.personappearances.find({{"face_image_urls.0":{{$exists:true}}, "appearances.start_time":{{$gte:ISODate("{a.tu}T00:00:00Z")}}}})
  .sort({{"appearances.start_time":1}}).forEach(r=>{{
    const vid = r.video_id ? r.video_id.toString() : null;
    if (vid && !(vid in vcam)) {{ const v = db.videos.findOne({{_id:r.video_id}},{{camera:1}}); vcam[vid] = v && v.camera ? (cam[v.camera.toString()] || v.camera.toString()) : null; }}
    const la = ph.includes(r.person_id.toString());
    out.push({{row: r._id.toString(), la: la, nguoi: la ? r.display_name : (ten[r.person_id.toString()] || r.display_name),
              url: r.face_image_urls[0], t: r.appearances.start_time.toISOString(), camera: vid ? vcam[vid] : null}});
  }});
print(JSON.stringify(out));''')

    theo_nguoi, theo_nhan_la = {}, {}
    for r in rows:
        (theo_nhan_la if r["la"] else theo_nguoi).setdefault(r["nguoi"], []).append(r)
    chon = []
    for ds in theo_nguoi.values():
        chon += rai_deu(ds, MOI_NGUOI)
    la = []
    for ds in theo_nhan_la.values():
        la += rai_deu(ds, MOI_NHAN_LA)
    la.sort(key=lambda r: r["t"])
    chon += rai_deu(la, TONG_LA)
    print(f"Lịch sử từ {a.tu}: {len(rows)} lượt có ảnh — chọn {len(chon)} "
          f"({sum(not r['la'] for r in chon)} lượt của {len(theo_nguoi)} người quen, "
          f"{sum(r['la'] for r in chon)} lượt người lạ)")

    # Kho khuôn mặt: sao ảnh huấn luyện theo đúng danh sách mẫu đang dùng.
    from modules.storage.face_training import load_bank
    emb_kho, nhan_kho, nguon = load_bank()
    anh_kho = mongo('''const o={}; db.images.find({},{image_url:1}).forEach(i=>o[i._id.toString()]=i.image_url); print(JSON.stringify(o));''')
    kho = []
    for nhan, src in zip(nhan_kho.tolist(), nguon.tolist()):
        url = anh_kho.get(src)
        if not url:
            continue
        f = f"kho/{src}.jpg"
        if tai(url, os.path.join(B.THU_MUC, f)):
            kho.append({"file": f, "label": nhan, "image_id": src})
    B.ghi_json(B.KHO_JSON, kho)
    print(f"Kho: sao {len(kho)}/{len(nhan_kho)} ảnh huấn luyện")

    # Ảnh thử + loại rò rỉ (so với vector kho đang dùng thật).
    may = B.BoMay(B.cau_hinh("goc"))
    K = emb_kho / (np.linalg.norm(emb_kho, axis=1, keepdims=True) + 1e-10)
    ds, ro_ri, loi = [], 0, 0
    for i, r in enumerate(chon):
        f = f"anh/{i:04d}.jpg"
        if not tai(r["url"], os.path.join(B.THU_MUC, f)):
            loi += 1
            continue
        img = cv2.imread(os.path.join(B.THU_MUC, f))
        e, _, _ = may.mot_anh(img) if img is not None else (None, 0, 0)
        if e is not None and float((K @ e).max()) >= RO_RI:
            ro_ri += 1
            continue
        ds.append({"id": f"{i:04d}", "file": f, "url": r["url"], "row": r["row"], "t": r["t"],
                   "camera": r["camera"], "he_thong": r["nguoi"],
                   "de_xuat": B.NGUOI_LA if r["la"] else r["nguoi"]})
    B.ghi_json(B.MANIFEST, {"tu": a.tu, "so_anh": len(ds), "loai_ro_ri": ro_ri, "loi_tai": loi,
                            "anh": ds})
    print(f"Bộ thử: {len(ds)} ảnh (loại {ro_ri} ảnh trùng kho, {loi} ảnh không tải được) → {B.MANIFEST}")


if __name__ == "__main__":
    main()
