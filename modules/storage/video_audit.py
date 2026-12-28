"""Nhận diện lại "người lạ" bằng TOÀN BỘ khuôn mặt trong đoạn video, không chỉ ảnh
đại diện đã cắt.

Vì sao (2/10/2026): camera chốt một vết là "người lạ" khi các khung đầu không đủ
rõ, rồi ghi lịch sử theo kết luận đó. Ảnh đã lưu là tấm đẹp nhất nhưng chỉ một vài
tấm; trong đoạn video có hàng chục khung khác cùng người đó, nhiều khung đủ rõ để
model nhận ra. Ví dụ người dùng chỉ ra: thứ Ba 29/9/2026 "Người lạ 13" thật ra là
Nguyen Van Trung.

Hai chỗ dùng:
  · nhan_dien_luot(faces) — NGAY LÚC QUAY XONG, trên máy, với các khuôn mặt của
    lượt đó mà tiến trình quay đã giữ (mọi khung hình của vết). Không tốn gì.
  · quet_video(...)       — RÀ SOÁT LỊCH SỬ: đọc lại đúng đoạn người lạ xuất hiện
    từ Cloudinary. Video lưu dạng "faststart" và Cloudinary nhận Range request, nên
    OpenCV/ffmpeg chỉ tải phần đọc tới — không tải cả file (đo: cả 106 video là
    3,46 GB, các đoạn có người lạ chỉ chừng một phần tư).

Quyết định "là ai" dùng ĐÚNG phép so của camera (face_identity.match: ≥ 0,40, hơn
người thứ hai ≥ 0,08) trên từng khuôn mặt, rồi bỏ phiếu — xem quyet_dinh().
"""
import math
import os

import cv2
import numpy as np

# Số khung lấy mẫu mỗi giây video khi rà soát, và tối đa số khung mỗi lượt.
MAU_MOI_GIAY = float(os.environ.get("AUDIT_SAMPLES_PER_SEC", "2"))
MAU_TOI_DA = int(os.environ.get("AUDIT_MAX_SAMPLES", "60"))
# Một khuôn mặt trong video thuộc về người lạ của lượt khi giống ảnh đã lưu của
# lượt đó chừng này (cùng thang với bước gom cụm khi ghi danh: 0,35–0,45).
CUNG_NGUOI = float(os.environ.get("AUDIT_SAME_PERSON", "0.40"))
DO_TIN_TOI_THIEU = 0.5


def quyet_dinh(ket_qua):
    """ket_qua: [(tên|None, điểm)] của các khuôn mặt CÙNG một người.

    Nhận là người quen `tên` khi:
      · ít nhất 2 khuôn mặt ra `tên` (hoặc chỉ có đúng 1 khuôn mặt và nó ra `tên`);
      · `tên` chiếm ≥ 1/3 số khuôn mặt — khung mờ/nghiêng ra "không biết" là bình
        thường, nhưng phải có đủ khung rõ;
      · người đứng nhì (nếu có) không quá 1/3 số phiếu của `tên` — mập mờ thì thôi.
    Trả về {"name", "votes", "faces", "score"} hoặc None.
    """
    n = len(ket_qua)
    if not n:
        return None
    phieu = {}
    diem = {}
    for ten, d in ket_qua:
        if ten:
            phieu[ten] = phieu.get(ten, 0) + 1
            diem.setdefault(ten, []).append(float(d))
    if not phieu:
        return None
    xep = sorted(phieu.items(), key=lambda x: -x[1])
    ten, so = xep[0]
    nhi = xep[1][1] if len(xep) > 1 else 0
    if so < 2 and n > 1:
        return None
    if so < math.ceil(n / 3) or nhi * 3 > so:
        return None
    return {"name": ten, "votes": so, "faces": n, "score": round(sum(diem[ten]) / len(diem[ten]), 3)}


def _kho():
    from ..multi_task import face_identity
    return face_identity.get_store()


def nhan_dien_luot(faces, toi_da=15):
    """Lúc vừa quay xong: lượt bị chốt là người lạ có thật là người lạ không?

    faces: danh sách {"image", "face_box", "kps", "det_score"} của MỘT lượt (mọi
    khung hình của vết). Lỗi thì trả None (giữ nguyên kết luận người lạ) — đây là
    lớp sửa sai, không được làm hỏng việc lưu.

    Chọn khung THEO CHẤT LƯỢNG (10/11/2026), không rải đều theo thời gian: lượt dài
    của Pham Van Son ngày 10/11 có nhiều khung nhoè/nghiêng hơn khung rõ, rải đều
    15 khung thì phiếu "không quen" của khung xấu lấn át. Giờ:
      · bỏ khung nhoè hẳn, lấy `toi_da` khung điểm chất lượng cao nhất;
      · khung không đủ TỐT mà không khớp ai thì không bỏ phiếu;
      · quyết định bằng appearance_rematch.quyet_dinh_luot (như sửa nhãn lịch sử);
      · chưa đủ thì so VECTOR ĐẠI DIỆN của 5 khung tốt nhất: khớp ≥ 0,50 và không
        có phiếu cho người khác thì nhận.
    """
    try:
        from ..multi_task import face_quality
        from ..multi_task.face_engine import get_engine
        from .appearance_rematch import DIEM_MANH, quyet_dinh_luot

        tot = []
        for f in faces or []:
            if (f.get("kps") is None or f.get("face_box") is None or f.get("image") is None
                    or float(f.get("det_score") or 0) < DO_TIN_TOI_THIEU):
                continue
            try:
                cl = face_quality.cham(f["image"], f["face_box"], f["kps"], f.get("det_score"))
            except Exception:
                continue
            if not cl["nhoe"]:
                tot.append((cl, f))
        if not tot:
            return None
        tot.sort(key=lambda x: -x[0]["q"])
        chon = tot[:toi_da]
        engine, kho = get_engine(), _kho()
        phieu, mau = [], []
        for cl, f in chon:
            det = (np.asarray(f["face_box"], dtype=np.float32), np.asarray(f["kps"], dtype=np.float32),
                   float(f.get("det_score") or 0))
            _kept, embs = engine.embed_boxes(f["image"], [det])
            if len(embs):
                ten, d, _g = kho.match(embs[0])
                # Khớp một người thì luôn là bằng chứng; KHÔNG khớp ai thì chỉ tính
                # khi khung đủ tốt để tin.
                phieu.append((ten, float(d), bool(cl["tot"]) or bool(ten)))
                mau.append((cl["q"], embs[0]))
        kq = quyet_dinh_luot(phieu)
        if kq or len(mau) < 2:
            return kq
        mau.sort(key=lambda x: -x[0])
        v = face_quality.mau_dai_dien([e for _q, e in mau[:5]], [q for q, _e in mau[:5]])
        ten, d, _g = kho.match(v)
        khac = {t for t, _d, _ok in phieu if t and t != ten}
        if ten and d >= DIEM_MANH and not khac:
            so = sum(1 for t, _d, _ok in phieu if t == ten)
            return {"name": ten, "votes": so, "faces": len(phieu), "score": round(float(d), 3)}
        return None
    except Exception as e:
        print(f"⚠️ Không nhận diện lại được lượt người lạ: {e}")
        return None


def _do_net(img):
    try:
        return float(cv2.Laplacian(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var())
    except Exception:
        return 0.0


def _doc_doan(cap, engine, a, b, fps, buoc, can_cat):
    """Đọc đoạn [a, b] giây của file, lấy mẫu mỗi `buoc` khung, tách mọi khuôn mặt.
    Trả về ([(emb, độ tin, bề rộng, chỉ số khung, ảnh cắt|None)], số khung đọc được)."""
    from .person_data import cat_khuon_mat

    cap.set(cv2.CAP_PROP_POS_FRAMES, int(a * fps))
    dau, het = int(a * fps), int(b * fps)
    mat, doc_duoc = [], 0
    for i in range(dau, het + 1):
        if not cap.grab():
            break
        doc_duoc += 1
        if (i - dau) % buoc:
            continue
        ok, frame = cap.retrieve()
        if not ok or frame is None:
            continue
        dets = engine.detect(frame)
        if not dets:
            continue
        kept, embs = engine.embed_boxes(frame, dets)
        for k, e in zip(kept, embs):
            box, _kps, sc = dets[k]
            if float(sc) < DO_TIN_TOI_THIEU:
                continue
            v = np.asarray(e, dtype=np.float32)
            v /= np.linalg.norm(v) + 1e-10
            mat.append((v, float(sc), float(box[2] - box[0]), i, cat_khuon_mat(frame, box) if can_cat else None))
    return mat, doc_duoc


def quet_video(video_url, giay_thuc, luot):
    """Rà soát các lượt người lạ trong MỘT video.

    giay_thuc: thời lượng quay thật (end - start) — video cũ khai sai tốc độ khung
               hình nên thời lượng file khác thời gian thật, phải quy đổi.
    luot: [{"id", "tu", "den" (giây tính từ đầu video, theo đồng hồ thật),
            "anh": [url ảnh mặt đã lưu], "them_anh": số ảnh mặt muốn tách thêm}]

    Trả về {"ok", "ly_do", "luot": {id: {"faces", "total_faces", "decision",
    "extra_urls", "ghi_chu"}}}.
    """
    from ..multi_task.face_engine import get_engine
    from . import stranger_samples
    from .person_data import upload_image

    # Đọc qua mạng đôi khi chập chờn: lần mở ra số khung/tốc độ vô lý, hoặc tua tới
    # đoạn cần đọc mà không lấy được khung nào (đo 2/10/2026: 37 lượt ra "0/0 khuôn
    # mặt", chạy lại thì đọc bình thường). Mở lại tối đa 3 lần.
    def mo():
        for _ in range(3):
            c = cv2.VideoCapture(video_url)
            if c.isOpened():
                f, n = c.get(cv2.CAP_PROP_FPS) or 0, c.get(cv2.CAP_PROP_FRAME_COUNT) or 0
                if f > 0 and n > 0 and (not giay_thuc or n / f >= 0.02 * giay_thuc):
                    return c, f, n
            c.release()
        return None, 0, 0

    cap, fps, so_khung = mo()
    if cap is None:
        return {"ok": False, "ly_do": "không mở được video (có thể đã bị xoá khỏi Cloudinary)", "luot": {}}
    dai_file = so_khung / fps
    # Video cũ khai cứng 10 khung/giây mà thực tế quay được ít hơn nhiều — có đoạn
    # 300 giây chỉ có 402 khung (file dài 40 giây, tỉ lệ 0,13). Khung hình vẫn rải
    # đều theo thời gian thật nên quy đổi tuyến tính là đúng.
    ti_le = dai_file / giay_thuc if giay_thuc and 0.02 < dai_file / giay_thuc < 1.5 else 1.0

    engine, kho = get_engine(), _kho()
    ra = {}
    for l in sorted(luot, key=lambda x: x["tu"]):
        a = max(0.0, (l["tu"] - 1.0) * ti_le)
        b = min(dai_file, (l["den"] + 1.0) * ti_le)
        if b <= a:
            ra[l["id"]] = {"faces": 0, "total_faces": 0, "decision": None, "extra_urls": [],
                           "ghi_chu": "ngoài độ dài video", "doc_loi": False}
            continue
        n_mau = max(1, min(MAU_TOI_DA, int((b - a) / ti_le * MAU_MOI_GIAY)))
        buoc = max(1, int((b - a) * fps / n_mau))
        mat, doc_duoc = _doc_doan(cap, engine, a, b, fps, buoc, bool(l.get("them_anh")))
        if not doc_duoc:
            # Tua tới đoạn này không lấy được khung nào — mở lại video rồi thử lần nữa.
            cap.release()
            cap, fps, so_khung = mo()
            if cap is not None:
                mat, doc_duoc = _doc_doan(cap, engine, a, b, fps, buoc, bool(l.get("them_anh")))
        if not doc_duoc:
            ra[l["id"]] = {"faces": 0, "total_faces": 0, "decision": None, "extra_urls": [],
                           "ghi_chu": "", "doc_loi": True}
            if cap is None:
                break
            continue

        # Khuôn mặt nào trong đoạn là người của lượt này?
        neo = [r["emb"] for r in (stranger_samples.danh_gia_url(u) for u in l.get("anh") or [])
               if r.get("emb") is not None]
        ghi_chu = ""
        if neo:
            N = np.stack(neo)
            cua_minh = [m for m in mat if float(np.max(N @ m[0])) >= CUNG_NGUOI]
        else:
            # Lượt cũ không có ảnh đã lưu: chỉ kết luận khi cả đoạn chỉ có MỘT người.
            cum = []
            for m in mat:
                for c in cum:
                    if float(c[0][0] @ m[0]) >= 0.45:
                        c.append(m)
                        break
                else:
                    cum.append([m])
            cum = [c for c in cum if len(c) >= 2]
            if len(cum) == 1:
                cua_minh = cum[0]
            else:
                cua_minh = []
                if len(cum) > 1:
                    ghi_chu = f"{len(cum)} người trong đoạn, không có ảnh đã lưu để biết ai"

        ket = []
        for v, *_ in cua_minh:
            ten, d, _g = kho.match(v)
            ket.append((ten, d))
        qd = quyet_dinh(ket)

        # Thiếu ảnh huấn luyện: tách thêm mặt đẹp, khác nhau, từ chính đoạn này.
        them = []
        if not qd and l.get("them_anh") and cua_minh:
            ung = [m for m in cua_minh if m[4] is not None and m[2] >= stranger_samples.MAT_NHO_NHAT
                   and m[1] >= stranger_samples.DO_TIN_THAP_NHAT and _do_net(m[4]) >= stranger_samples.DO_NET_THAP_NHAT]
            ung.sort(key=lambda m: m[1] * min(1.0, m[2] / 112.0), reverse=True)
            da = [r for r in neo]
            for m in ung:
                if len(them) >= l["them_anh"]:
                    break
                if da and float(np.max(np.stack(da) @ m[0])) > stranger_samples.TRUNG:
                    continue
                try:
                    them.append(upload_image(m[4], folder="face_crops"))
                    da.append(m[0])
                except Exception as e:
                    print(f"⚠️ Không tải được ảnh mặt tách từ video: {e}")
        ra[l["id"]] = {"faces": len(cua_minh), "total_faces": len(mat), "decision": qd,
                       "extra_urls": them, "ghi_chu": ghi_chu, "doc_loi": False}
    if cap is not None:
        cap.release()
    stranger_samples.luu()
    return {"ok": True, "ly_do": "", "luot": ra}
