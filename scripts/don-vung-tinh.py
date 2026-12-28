#!/usr/bin/env python3
"""Dọn những lượt xuất hiện KHÔNG PHẢI NGƯỜI, và video chỉ chứa chúng.

HAI LUẬT, mỗi luật ứng với một loại rác đã nhìn tận mắt ngày 9/9/2026:

  1. VÙNG TĨNH — video có một chỗ ra khuôn mặt suốt hàng trăm khung hình mà
     không nhúc nhích. Bằng chứng: video c2a76d, 05:43 sáng, phòng không một
     bóng người, 163 lần dò ra mặt ở đúng một chỗ trong 149 giây, lệch tâm
     0.024. Đó là một mảng hoa văn trên bức tranh tường đỏ, và nó đã sinh ra
     bản ghi "Stranger 1 — 05:43:55 đến 05:47:46" kèm 18 MB video phòng trống.

  2. KHÔNG CÓ KHUÔN MẶT ĐẦY ĐỦ — lượt xuất hiện không nhận ra là ai VÀ không
     giữ được tấm mặt nào. Bản ghi kiểu này không trả lời được gì: không biết
     ai, cũng chẳng có gì để nhìn. Ảnh duy nhất kèm theo là ảnh toàn khung đã
     vẽ khung xanh — đúng những tấm bị phàn nàn.

Video chỉ bị xoá khi KHÔNG CÒN bản ghi nào bám vào nó. Một đoạn có cả người
thật lẫn rác thì chỉ mất phần rác.

Xoá trên Cloudinary là VĨNH VIỄN, không có thùng rác. Luôn xem trước.

Dùng:
    python scripts/don-vung-tinh.py            # xem trước, không xoá
    python scripts/don-vung-tinh.py --apply    # làm thật
"""

import json
import os
import subprocess
import sys
import tempfile

import cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from modules.multi_task import static_regions as vt  # noqa: E402

APPLY = "--apply" in sys.argv
MONGO = os.environ.get("MONGO_DB_URL", "mongodb://127.0.0.1:27017/TrienLamDB")

# Ngưỡng cho phép đọc lại một đoạn video đã ghi. Khác với sổ tay chạy trực tiếp
# ở chỗ đo theo SỐ KHUNG lấy mẫu chứ không theo giây thực, nên số lần nhỏ hơn.
SO_LAN = 20
GIAY = 30.0
LECH = 0.06
BUOC = 5          # cứ 5 khung lấy 1


def mongo(js):
    ra = subprocess.run(["mongosh", MONGO, "--quiet", "--eval", js],
                        capture_output=True, text=True)
    if ra.returncode:
        raise RuntimeError(ra.stderr.strip() or "mongosh lỗi")
    return ra.stdout


def public_id(url):
    """Rút public_id từ URL Cloudinary. Cùng cách với scripts/cleanup-cloudinary.js."""
    try:
        duong = url.split("/upload/", 1)[1]
    except IndexError:
        return None
    phan = [p for p in duong.split("/") if p]
    while phan and (phan[0].startswith("v") and phan[0][1:].isdigit()
                    or (len(phan[0]) <= 4 and "_" in phan[0])):
        phan.pop(0)
    if not phan:
        return None
    return "/".join(phan).rsplit(".", 1)[0]


def _iou(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    if x2 <= x1 or y2 <= y1:
        return 0.0
    giao = (x2 - x1) * (y2 - y1)
    return giao / ((a[2]-a[0])*(a[3]-a[1]) + (b[2]-b[0])*(b[3]-b[1]) - giao)


def _sd(v):
    m = sum(v) / len(v)
    return (sum((x - m) ** 2 for x in v) / len(v)) ** 0.5


def co_vung_tinh(url, engine):
    """Video này có chỗ nào ra mặt mà không nhúc nhích không. (có, mô tả)"""
    tmp = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False)
    tmp.close()
    try:
        subprocess.run(["curl", "-sL", "-o", tmp.name, url], check=True, timeout=600)
        cap = cv2.VideoCapture(tmp.name, cv2.CAP_FFMPEG)
        fps = cap.get(cv2.CAP_PROP_FPS) or 10.0
        cum = []
        i = 0
        while True:
            ok, f = cap.read()
            if not ok:
                break
            i += 1
            if i % BUOC:
                continue
            for box, _kps, _sc in engine.detect(f):
                b = [float(v) for v in box[:4]]
                for c in cum:
                    if _iou(c["moi"], b) > 0.5:
                        c["it"].append((i / fps, b))
                        c["moi"] = b
                        break
                else:
                    cum.append({"moi": b, "it": [(i / fps, b)]})
        cap.release()
        for c in cum:
            it = c["it"]
            n = len(it)
            if n < SO_LAN:
                continue
            giay = it[-1][0] - it[0][0]
            if giay < GIAY:
                continue
            bw = sum(b[2] - b[0] for _t, b in it) / n
            cx = [(b[0] + b[2]) / 2 for _t, b in it]
            cy = [(b[1] + b[3]) / 2 for _t, b in it]
            lech = ((_sd(cx) ** 2 + _sd(cy) ** 2) ** 0.5) / max(bw, 1)
            if lech <= LECH:
                return True, (f"{n} lần dò ở đúng một chỗ trong {giay:.0f}s, "
                              f"lệch tâm {lech:.3f}")
        return False, ""
    finally:
        os.unlink(tmp.name)


def main():
    print("⚠️  CHẾ ĐỘ XOÁ THẬT\n" if APPLY else "👀 Xem trước — không xoá gì cả\n")

    ra = mongo('''
    db.personappearances.aggregate([
      {$addFields:{ten:{$ifNull:["$display_name","$person_info.full_name"]},
                   nmat:{$size:{$ifNull:["$face_image_urls",[]]}}}},
      {$lookup:{from:"videos",localField:"video_id",foreignField:"_id",as:"v"}},
      {$project:{id:{$toString:"$_id"}, ten:1, nmat:1,
                 cap:"$capture_image_url", faces:{$ifNull:["$face_image_urls",[]]},
                 vid:{$toString:"$video_id"},
                 vurl:{$arrayElemAt:["$v.video_url",0]},
                 cam:{$arrayElemAt:["$v.camera.camera_code",0]},
                 giay:{$divide:[{$subtract:["$appearances.end_time","$appearances.start_time"]},1000]},
                 t:"$appearances.start_time"}}
    ]).forEach(r=>print(JSON.stringify(r)))
    ''')
    recs = [json.loads(l) for l in ra.splitlines() if l.startswith("{")]
    print(f"{len(recs)} lượt xuất hiện trong CSDL")

    # Chỉ xét những lượt CHƯA NHẬN RA và KHÔNG có ảnh mặt nào. Người đã nhận ra
    # thì bản ghi vẫn trả lời được "ai, lúc nào" — không đụng tới.
    from modules.storage.person_data import _chua_nhan_ra
    nghi = [r for r in recs if r["nmat"] == 0 and _chua_nhan_ra(r.get("ten"))]
    print(f"  {len(nghi)} lượt chưa nhận ra và không có ảnh mặt")

    co_video = [r for r in nghi if r.get("vurl")]
    mat_video = len(nghi) - len(co_video)
    print(f"  {len(co_video)} trong số đó còn video để đối chiếu, "
          f"{mat_video} đã mất video (không kiểm được — GIỮ NGUYÊN)\n")

    engine = None
    da_kiem = {}
    xoa_ban_ghi = []
    for r in co_video:
        vid = r["vid"]
        if vid not in da_kiem:
            if engine is None:
                from modules.multi_task import face_engine
                engine = face_engine.get_engine()
            try:
                da_kiem[vid] = co_vung_tinh(r["vurl"], engine)
            except Exception as e:
                print(f"  ⚠️ không đọc được video {vid[-6:]}: {e}")
                da_kiem[vid] = (False, "")
        tinh, mo_ta = da_kiem[vid]
        ly_do = f"vùng tĩnh — {mo_ta}" if tinh else "không có khuôn mặt đầy đủ"
        xoa_ban_ghi.append({**r, "ly_do": ly_do})
        print(f"  XOÁ {r['id'][-6:]}  {str(r['ten'])[:12]:<12} {r['cam']} "
              f"{r['giay']:.0f}s  {str(r['t'])[:19]}  ← {ly_do}")

    if not xoa_ban_ghi:
        print("Không có gì để dọn.")
        return

    # Video nào SẼ KHÔNG CÒN bản ghi nào bám vào thì xoá theo.
    con_lai = {}
    for r in recs:
        con_lai.setdefault(r["vid"], 0)
    for r in recs:
        if r["id"] not in {x["id"] for x in xoa_ban_ghi}:
            con_lai[r["vid"]] += 1
    xoa_video = sorted({r["vid"]: r for r in xoa_ban_ghi
                        if con_lai.get(r["vid"], 0) == 0 and r.get("vurl")}.values(),
                       key=lambda r: r["vid"])

    print(f"\nXoá {len(xoa_ban_ghi)} bản ghi, {len(xoa_video)} video:")
    for r in xoa_video:
        print(f"  video {r['vid'][-6:]}  {r['cam']}  {r['vurl']}")
    giu_video = {r["vid"] for r in xoa_ban_ghi} - {r["vid"] for r in xoa_video}
    for v in sorted(giu_video):
        print(f"  giữ video {v[-6:]} — vẫn còn bản ghi khác bám vào")

    if not APPLY:
        print("\nChạy lại với --apply để làm thật.")
        return

    import cloudinary
    import cloudinary.api
    from dotenv import load_dotenv
    load_dotenv(os.path.join(ROOT, "backend", ".env"))
    # Khai BẰNG TAY từng khoá, không dựa vào CLOUDINARY_URL: thư viện đọc biến đó
    # đúng một lần lúc import, tức là TRƯỚC load_dotenv.
    cloudinary.config(
        cloud_name=os.environ["CLOUDINARY_CLOUD_NAME"],
        api_key=os.environ["CLOUDINARY_API_KEY"],
        api_secret=os.environ["CLOUDINARY_API_SECRET"],
        secure=True,
    )

    anh = [p for p in (public_id(u) for r in xoa_ban_ghi
                       for u in ([r["cap"]] if r.get("cap") else []) + (r.get("faces") or []))
           if p]
    for i in range(0, len(anh), 100):
        cloudinary.api.delete_resources(anh[i:i + 100], resource_type="image")
    print(f"  ✅ xoá {len(anh)} ảnh trên Cloudinary")

    vids = [p for p in (public_id(r["vurl"]) for r in xoa_video) if p]
    for i in range(0, len(vids), 100):
        cloudinary.api.delete_resources(vids[i:i + 100], resource_type="video")
    print(f"  ✅ xoá {len(vids)} video trên Cloudinary")

    ids = ",".join(f'ObjectId("{r["id"]}")' for r in xoa_ban_ghi)
    vs = ",".join(f'ObjectId("{r["vid"]}")' for r in xoa_video)
    lenh = f'print(db.personappearances.deleteMany({{_id:{{$in:[{ids}]}}}}).deletedCount)'
    if vs:
        lenh += f';print(db.videos.deleteMany({{_id:{{$in:[{vs}]}}}}).deletedCount)'
    print("  CSDL đã xoá: " + " / ".join(mongo(lenh).split()))


if __name__ == "__main__":
    main()
