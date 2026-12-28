"""Sổ tay NGƯỜI LẠ — giữ danh tính ổn định cho người không có trong CSDL.

VẤN ĐỀ ĐANG GIẢI
Mọi người không nhận ra đều mang đúng một cái tên: "Unknown". Hệ quả đo được ngày
26/8/2026: một người đi qua camera trong 90 giây sinh ra BA bản ghi "Unknown" rời
rạc, nằm trên hai video khác nhau — nhìn vào lịch sử tưởng ba người khác nhau.
Và nếu hai người lạ cùng đứng trước camera thì cả hai chung một tên, không cách
nào biết ai là ai.

CÁCH GIẢI
Khi một mã bám vết chốt là người lạ, lấy đặc trưng khuôn mặt của họ đem so với sổ
tay này. Giống ai đó đã ghi thì dùng lại đúng nhãn cũ ("Stranger 1"); không giống
ai thì cấp nhãn mới.

VÌ SAO NAY LƯU XUỐNG ĐĨA (1/10/2026)
Bản đầu chỉ giữ trong bộ nhớ 15 phút, và đánh số lại từ 1 mỗi lần máy AI khởi
động lại. Đo trên dữ liệu thật: 301 bản ghi người lạ mang 205 nhãn khác nhau,
nhưng gom theo khuôn mặt chỉ còn khoảng 31 người — một nhân viên trực gian hàng
một mình chiếm 168 bản ghi dưới 60 nhãn. Tệ hơn, "Stranger 7" hôm qua và "Stranger
7" hôm nay có thể là hai người khác nhau. Nay:
  - nhãn KHÔNG BAO GIỜ dùng lại (số đếm lưu cùng sổ);
  - sổ giữ 30 ngày, không phải 15 phút;
  - định kỳ `gom_dinh_ky()` GỘP các nhãn hoá ra là cùng một người (nhãn cũ nhất
    được giữ), và CHUYỂN nhãn sang người quen khi người đó vừa được ghi danh —
    lịch sử từ trước khi ghi danh về đúng tên họ.

NGƯỠNG (đo ngày 1/10/2026 trên 357 ảnh mặt đã lưu, 8 người quen):
  - cùng một người, hai ảnh bất kỳ: trung vị 0,63, phân vị 5% là 0,40;
  - hai người khác nhau: cao nhất 0,27;
  - ảnh so với tâm cụm của chính người đó: thấp nhất 0,55;
  - tâm cụm người quen so với kho khuôn mặt: đúng người ≥ 0,72, người thứ nhì ≤ 0,29.
Ngưỡng nhận lại 0,50 và gộp 0,50 nằm giữa vùng trống 0,27–0,55. Vẫn cao hơn ngưỡng
nhận diện thường (0,40): gộp nhầm hai người lạ làm hỏng lịch sử mà không ai phát
hiện được, còn tách nhầm chỉ làm danh sách dài thêm một dòng — và lần gom sau sẽ
sửa lại.

VÌ SAO NAY GIỮ BỘ ẢNH MẪU THAY VÌ MỘT TÂM CỘNG DỒN (10/11/2026)
"Người lạ 43" hoá ra chứa 4 người (một thanh niên đeo kính, Pham Van Son, một
người lớn tuổi, Người cũ 5). Cơ chế: mỗi nhãn chỉ giữ TỔNG các vector, gộp hai nhãn
khi hai TÂM giống nhau ≥ 0,50 rồi cộng tổng lại. Tâm của nhiều người là "khuôn mặt
trung bình" — giống ai cũng vừa vừa — nên nó hút dần người khác vào (gộp dây
chuyền). Nay:
  - mỗi nhãn giữ tối đa MAX_MAU vector mẫu (bỏ mẫu trùng);
  - nhận lại: trung bình 3 mẫu giống nhất ≥ SIMILARITY (một mẫu lạc không đủ hút);
  - gộp: LIÊN KẾT TRUNG BÌNH (trung bình MỌI cặp mẫu giữa hai nhãn) ≥ MERGE —
    nhãn trộn nhiều người có liên kết trung bình thấp, không hút thêm ai; nhãn
    giống một người quen (≥ GIONG_NGUOI_QUEN) không được gộp với nhãn khác;
  - chuyển sang người quen: trung bình MỌI mẫu so với người đó — nhãn trộn không
    bị chuyển cả khối sang một người;
  - dat_mau(): trang Duyệt người lạ đặt lại bộ mẫu theo đúng các ảnh đã lưu của
    nhãn (sau khi lượt nhầm đã được sửa về người quen).
"""
import json
import os
import threading
import time

import numpy as np

# Giống tâm của một người lạ bao nhiêu thì coi là người đó.
SIMILARITY = float(os.environ.get("STRANGER_SIMILARITY", "0.50"))
# Tâm của hai nhãn giống nhau bao nhiêu thì gộp làm một.
MERGE_SIMILARITY = float(os.environ.get("STRANGER_MERGE", "0.50"))
# Tâm của một nhãn giống người quen trong kho bao nhiêu thì chuyển sang người đó,
# và phải hơn người thứ nhì ít nhất chừng này.
PROMOTE_SIMILARITY = float(os.environ.get("STRANGER_PROMOTE", "0.55"))
PROMOTE_MARGIN = float(os.environ.get("STRANGER_PROMOTE_MARGIN", "0.15"))
# Không thấy lại trong bao nhiêu giây thì quên (mặc định 30 ngày).
TTL = float(os.environ.get("STRANGER_TTL", str(30 * 24 * 3600)))
# Giữ nhiều nhất bao nhiêu người lạ.
MAX_ENTRIES = int(os.environ.get("STRANGER_MAX", "5000"))
# Bộ mẫu của mỗi nhãn: tối đa bao nhiêu vector, và giống nhau tới đâu thì coi là trùng.
MAX_MAU = int(os.environ.get("STRANGER_EXEMPLARS", "20"))
MAU_TRUNG = float(os.environ.get("STRANGER_EXEMPLAR_DUP", "0.92"))
TOP_K = 3
# Nhãn giống một người quen tới mức này thì không gộp với nhãn người lạ nào khác
# (chỉ chờ chuyển sang người quen hoặc để trang Duyệt sửa từng lượt).
GIONG_NGUOI_QUEN = float(os.environ.get("STRANGER_KNOWN_GUARD", "0.45"))

# Nhãn KHÔNG DẤU, và bằng tiếng Anh.
#
# Nhãn này được vẽ thẳng lên khung hình bằng cv2.putText, mà putText chỉ dựng được
# bảng chữ Hershey — không có ký tự Unicode nào. "Người lạ 1" ra màn hình thành một
# dãy ô vuông. Trang web tự dịch sang tiếng Việt khi hiển thị.
LABEL_FORMAT = os.environ.get("STRANGER_LABEL", "Stranger {n}")

TEP_LUU = os.environ.get(
    "STRANGER_REGISTRY_PATH",
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__)))), "state", "nguoi_la.npz"),
)

_lock = threading.RLock()
# Mỗi người lạ: {"n", "label", "ex": ma trận (m, 512) các vector mẫu đã chuẩn hoá,
# "count", "first_seen", "seen_at"}.
_entries = []
_next_index = 1
# Nhãn đã bị gộp/chuyển -> nhãn (hoặc tên người quen) thay thế. Giữ lại để bản
# ghi tải lên MUỘN (đoạn video 5 phút) mang nhãn cũ vẫn được đổi đúng.
_alias = {}
# Thay đổi chưa báo được cho backend: [{"from", "to", "kind": "merge"|"promote"}].
_cho_dong_bo = []
_da_nap = False
_ban = False   # có thay đổi chưa ghi xuống đĩa


def _chuan_hoa(v):
    v = np.asarray(v, dtype=np.float32).ravel()
    return v / (np.linalg.norm(v) + 1e-10)


def _tam(e):
    return _chuan_hoa(e["ex"].mean(0))


def _diem(e, v):
    """Một khuôn mặt giống nhãn `e` bao nhiêu: trung bình TOP_K mẫu giống nhất."""
    s = e["ex"] @ v
    k = min(TOP_K, len(s))
    return float(np.sort(s)[-k:].mean())


def _them_mau(e, v):
    """Thêm vector v vào bộ mẫu của e: bỏ nếu trùng, đầy thì bỏ mẫu thừa nhất."""
    ex = e["ex"]
    if len(ex) and float((ex @ v).max()) >= MAU_TRUNG:
        return
    ex = np.vstack([ex, v[None, :]]) if len(ex) else v[None, :].copy()
    if len(ex) > MAX_MAU:
        S = ex @ ex.T
        np.fill_diagonal(S, -1.0)
        ex = np.delete(ex, int(np.argmax(S.max(1))), axis=0)
    e["ex"] = ex.astype(np.float32)


def _gop_mau(a, b):
    """Bộ mẫu của hai nhãn gộp lại (cắt về MAX_MAU)."""
    for v in b["ex"]:
        _them_mau(a, v)


# ---------------------------------------------------------------------------
# Đọc / ghi
# ---------------------------------------------------------------------------

def _nap():
    """Đọc sổ từ đĩa đúng một lần. Gọi trong lock."""
    global _entries, _next_index, _alias, _cho_dong_bo, _da_nap
    if _da_nap:
        return
    _da_nap = True
    if not os.path.exists(TEP_LUU):
        return
    try:
        d = np.load(TEP_LUU, allow_pickle=False)
        meta = json.loads(str(d["meta"]))
        if "mau" in d.files:
            mau, vt = d["mau"], 0
            _entries = []
            for m in meta["entries"]:
                k = int(m["m"])
                _entries.append({"n": int(m["n"]), "label": m["label"],
                                 "ex": mau[vt:vt + k].astype(np.float32),
                                 "count": int(m["count"]), "first_seen": float(m["first_seen"]),
                                 "seen_at": float(m["seen_at"])})
                vt += k
        else:
            # Sổ kiểu cũ (một tổng mỗi nhãn): tổng chuẩn hoá thành MỘT mẫu.
            sums = d["sums"]
            _entries = [
                {"n": int(m["n"]), "label": m["label"], "ex": _chuan_hoa(sums[i])[None, :],
                 "count": int(m["count"]), "first_seen": float(m["first_seen"]),
                 "seen_at": float(m["seen_at"])}
                for i, m in enumerate(meta["entries"])
            ]
        _next_index = int(meta.get("next_index", 1))
        _alias = dict(meta.get("alias", {}))
        _cho_dong_bo = list(meta.get("pending", []))
        # Phòng khi tệp bị sửa tay: số mới luôn lớn hơn mọi số đang dùng.
        if _entries:
            _next_index = max(_next_index, max(e["n"] for e in _entries) + 1)
        print(f"📒 Sổ người lạ: {len(_entries)} người, nhãn kế tiếp {_next_index}")
    except Exception as e:
        print(f"⚠️ Không đọc được sổ người lạ {TEP_LUU}: {e}")


def luu():
    """Ghi sổ xuống đĩa nếu có thay đổi. Ghi ra tệp tạm rồi đổi tên — tắt máy giữa
    chừng không làm hỏng sổ cũ."""
    global _ban
    with _lock:
        if not _ban:
            return False
        meta = {
            "next_index": _next_index,
            "alias": _alias,
            "pending": _cho_dong_bo,
            "entries": [{**{k: e[k] for k in ("n", "label", "count", "first_seen", "seen_at")},
                         "m": int(len(e["ex"]))} for e in _entries],
        }
        mau = (np.vstack([e["ex"] for e in _entries if len(e["ex"])]).astype(np.float32)
               if any(len(e["ex"]) for e in _entries) else np.empty((0, 512), np.float32))
        _ban = False
    os.makedirs(os.path.dirname(TEP_LUU), exist_ok=True)
    tam = TEP_LUU + ".tmp.npz"
    np.savez(tam, meta=np.array(json.dumps(meta, ensure_ascii=False)), mau=mau)
    os.replace(tam, TEP_LUU)
    return True


def _don_het_han(bay_gio):
    """Bỏ những người lạ đã lâu không thấy. Gọi trong lock."""
    global _entries, _ban
    con = [e for e in _entries if bay_gio - e["seen_at"] <= TTL]
    if len(con) != len(_entries):
        _entries, _ban = con, True


# ---------------------------------------------------------------------------
# Nhận diện
# ---------------------------------------------------------------------------

def _gan_nhat(v):
    tot, diem = None, -1.0
    for e in _entries:
        s = _diem(e, v)
        if s > diem:
            tot, diem = e, s
    return tot, diem


def nhan_dien(embedding, bay_gio=None):
    """Trả về nhãn ổn định cho một khuôn mặt lạ.

    Giống người đã có trong sổ thì dùng lại nhãn đó và bồi thêm mẫu; không giống
    ai thì cấp nhãn mới.
    """
    global _next_index, _ban
    if embedding is None:
        return None
    bay_gio = time.time() if bay_gio is None else bay_gio
    v = _chuan_hoa(embedding)

    with _lock:
        _nap()
        _don_het_han(bay_gio)

        tot_nhat, diem_tot = _gan_nhat(v)
        if tot_nhat is not None and diem_tot >= SIMILARITY:
            tot_nhat["seen_at"] = bay_gio
            _them_mau(tot_nhat, v)
            tot_nhat["count"] += 1
            _ban = True
            return tot_nhat["label"]

        # Sổ đầy thì bỏ người lâu không thấy nhất, chứ không từ chối ghi: từ chối
        # nghĩa là quay lại cảnh mọi người lạ chung một tên.
        if len(_entries) >= MAX_ENTRIES:
            _entries.sort(key=lambda e: e["seen_at"])
            _entries.pop(0)

        n = _next_index
        _next_index += 1
        nhan = LABEL_FORMAT.format(n=n)
        _entries.append({"n": n, "label": nhan, "ex": v[None, :].copy(), "count": 1,
                         "first_seen": bay_gio, "seen_at": bay_gio})
        _ban = True
        return nhan


def bo_sung(label, embedding, bay_gio=None):
    """Thêm một mẫu nữa cho người lạ đang được bám theo.

    Mã bám vết chỉ xin nhãn MỘT lần lúc chốt; các lần tính lại đặc trưng sau đó
    (mỗi ~40 khung) đổ về đây để tâm của người đó vững dần. Chỉ nhận khi mẫu vẫn
    giống tâm — mã bám vết có thể đã nhảy sang người khác.
    """
    global _ban
    if not label or embedding is None:
        return False
    v = _chuan_hoa(embedding)
    with _lock:
        _nap()
        label = _giai(label)
        for e in _entries:
            if e["label"] == label:
                if _diem(e, v) < SIMILARITY:
                    return False
                _them_mau(e, v)
                e["count"] += 1
                e["seen_at"] = time.time() if bay_gio is None else bay_gio
                _ban = True
                return True
    return False


def _giai(label):
    """Đi theo chuỗi bí danh tới nhãn hiện hành. Gọi trong lock."""
    seen = set()
    while label in _alias and label not in seen:
        seen.add(label)
        label = _alias[label]
    return label


def giai_nhan(label):
    """Nhãn (hoặc tên người quen) mà `label` hiện được gộp vào. Không đổi thì trả
    lại chính nó. Dùng khi ghi bản ghi xuất hiện: đoạn video tải lên muộn tới 5
    phút, trong lúc đó nhãn có thể đã bị gộp."""
    if not label:
        return label
    with _lock:
        _nap()
        return _giai(label)


# ---------------------------------------------------------------------------
# Gom định kỳ
# ---------------------------------------------------------------------------

def gom_dinh_ky(kho=None):
    """Gộp các nhãn cùng một người, và chuyển nhãn sang người quen nếu khớp kho.

    kho: face_identity.IdentityStore (có .names, .centroids). None = bỏ qua bước
    chuyển sang người quen.

    Trả về danh sách thay đổi vừa làm [{"from", "to", "kind"}]; các thay đổi này
    cũng được xếp vào hàng chờ báo cho backend (`lay_cho_dong_bo`).
    """
    global _entries, _ban
    doi = []
    with _lock:
        _nap()

        # 1) GỘP theo LIÊN KẾT TRUNG BÌNH. Lặp: lấy cặp giống nhất, gộp vào nhãn CŨ
        # hơn (số nhỏ hơn) — người xem lịch sử thấy tên quen thuộc từ đầu. Nhãn
        # giống một người quen thì đứng ngoài (xem GIONG_NGUOI_QUEN).
        B = (np.asarray(kho.centroids, dtype=np.float32)
             if kho is not None and len(getattr(kho, "names", [])) else None)

        def giong_quen(e):
            return B is not None and float((B @ e["ex"].T).mean(1).max()) >= GIONG_NGUOI_QUEN

        ung = [e for e in _entries if len(e["ex"]) and not giong_quen(e)]
        while len(ung) >= 2:
            X = np.vstack([e["ex"] for e in ung])
            dau = np.cumsum([0] + [len(e["ex"]) for e in ung[:-1]])
            dem = np.array([len(e["ex"]) for e in ung], np.float32)
            Sx = X @ X.T
            S = np.add.reduceat(np.add.reduceat(Sx, dau, axis=0), dau, axis=1) / np.outer(dem, dem)
            np.fill_diagonal(S, -1.0)
            i, j = np.unravel_index(int(np.argmax(S)), S.shape)
            if S[i, j] < MERGE_SIMILARITY:
                break
            giu, bo = (ung[i], ung[j]) if ung[i]["n"] < ung[j]["n"] else (ung[j], ung[i])
            _gop_mau(giu, bo)
            giu["count"] += bo["count"]
            giu["first_seen"] = min(giu["first_seen"], bo["first_seen"])
            giu["seen_at"] = max(giu["seen_at"], bo["seen_at"])
            _entries = [e for e in _entries if e is not bo]
            ung = [e for e in ung if e is not bo]
            _alias[bo["label"]] = giu["label"]
            doi.append({"from": bo["label"], "to": giu["label"], "kind": "merge"})

        # 2) CHUYỂN SANG NGƯỜI QUEN. Người lạ hôm qua được ghi danh hôm nay thì
        # mọi lượt xuất hiện cũ của họ về đúng tên.
        if kho is not None and len(getattr(kho, "names", [])) and _entries:
            B = np.asarray(kho.centroids, dtype=np.float32)
            con = []
            for e in _entries:
                # Trung bình MỌI mẫu (không phải mẫu giống nhất): nhãn trộn nhiều
                # người không bị chuyển cả khối sang một người.
                s = (B @ e["ex"].T).mean(1)
                thu_tu = np.argsort(s)[::-1]
                nhat = float(s[thu_tu[0]])
                nhi = float(s[thu_tu[1]]) if len(thu_tu) > 1 else -1.0
                if nhat >= PROMOTE_SIMILARITY and nhat - nhi >= PROMOTE_MARGIN:
                    ten = kho.names[int(thu_tu[0])]
                    _alias[e["label"]] = ten
                    doi.append({"from": e["label"], "to": ten, "kind": "promote"})
                else:
                    con.append(e)
            _entries = con

        if doi:
            _cho_dong_bo.extend(doi)
            _ban = True
    return doi


def tam_cua(label):
    """Tâm khuôn mặt (đã chuẩn hoá) của một nhãn người lạ, hoặc None nếu nhãn đã
    hết hạn/đã gộp. Trang Duyệt người lạ dùng để lọc mẫu ảnh lẫn người khác."""
    with _lock:
        _nap()
        label = _giai(label)
        for e in _entries:
            if e["label"] == label:
                return _tam(e)
    return None


def chuyen_thanh(label, ten):
    """Quản trị viên vừa duyệt `label` thành người đã biết `ten` (Người cũ N hoặc
    nhân sự). Gỡ nhãn khỏi sổ và để bí danh lại, để bản ghi tải lên muộn mang nhãn
    cũ vẫn về đúng tên. KHÔNG xếp vào hàng đồng bộ: backend đã tự đổi lịch sử."""
    global _entries, _ban
    with _lock:
        _nap()
        hien = _giai(label)
        _entries = [e for e in _entries if e["label"] != hien]
        _alias[label] = ten
        if hien != label:
            _alias[hien] = ten
        _ban = True
    luu()


def dat_mau(label, embs):
    """Đặt lại bộ mẫu của `label` theo đúng các ảnh mặt đã lưu của nhãn đó (trang
    Duyệt người lạ gọi sau khi đã sửa các lượt nhầm về người quen / tách nhãn).
    Nhãn không còn trong sổ (hết hạn) thì thêm lại với đúng số cũ."""
    global _next_index, _ban
    vs = [_chuan_hoa(v) for v in embs if v is not None]
    if not label or not vs:
        return False
    with _lock:
        _nap()
        label = _giai(label)
        e = next((x for x in _entries if x["label"] == label), None)
        if e is None:
            try:
                n = int(str(label).rsplit(" ", 1)[-1])
            except ValueError:
                return False
            if label in _alias or any(x["n"] == n for x in _entries):
                return False
            bay_gio = time.time()
            e = {"n": n, "label": label, "ex": np.empty((0, 512), np.float32), "count": 0,
                 "first_seen": bay_gio, "seen_at": bay_gio}
            _entries.append(e)
            _next_index = max(_next_index, n + 1)
        e["ex"] = np.empty((0, vs[0].shape[0]), np.float32)
        for v in vs:
            _them_mau(e, v)
        e["count"] = max(e["count"], len(vs))
        _ban = True
    return True


def nhan_moi(embs):
    """Cấp một nhãn MỚI với bộ mẫu cho trước (tách một nhóm lượt ra khỏi nhãn bị
    trộn). Trả về nhãn."""
    global _next_index, _ban
    vs = [_chuan_hoa(v) for v in embs if v is not None]
    if not vs:
        return None
    with _lock:
        _nap()
        n = _next_index
        _next_index += 1
        nhan = LABEL_FORMAT.format(n=n)
        bay_gio = time.time()
        e = {"n": n, "label": nhan, "ex": np.empty((0, vs[0].shape[0]), np.float32), "count": len(vs),
             "first_seen": bay_gio, "seen_at": bay_gio}
        for v in vs:
            _them_mau(e, v)
        _entries.append(e)
        _ban = True
        return nhan


def quen(label):
    """Quản trị viên XOÁ người lạ này (10/11/2026): gỡ khỏi sổ. Không để bí danh —
    lần sau gặp lại khuôn mặt này thì cấp nhãn mới như người chưa từng thấy."""
    global _entries, _ban
    with _lock:
        _nap()
        hien = _giai(label)
        truoc = len(_entries)
        _entries = [e for e in _entries if e["label"] != hien]
        if len(_entries) != truoc:
            _ban = True
    luu()
    return truoc != len(_entries)


def lay_cho_dong_bo():
    with _lock:
        _nap()
        return list(_cho_dong_bo)


def da_dong_bo(so_luong):
    """Backend đã nhận `so_luong` thay đổi đầu hàng chờ."""
    global _cho_dong_bo, _ban
    with _lock:
        _cho_dong_bo = _cho_dong_bo[so_luong:]
        _ban = True


# ---------------------------------------------------------------------------
# Tiện ích
# ---------------------------------------------------------------------------

def snapshot():
    with _lock:
        _nap()
        return {
            "count": len(_entries),
            "similarity": SIMILARITY,
            "merge": MERGE_SIMILARITY,
            "ttl": TTL,
            "next_index": _next_index,
            "pending_sync": len(_cho_dong_bo),
            "strangers": [
                {"label": e["label"], "samples": e["count"], "exemplars": int(len(e["ex"])),
                 "seconds_ago": round(time.time() - e["seen_at"], 1)}
                for e in sorted(_entries, key=lambda x: x["seen_at"], reverse=True)[:50]
            ],
        }


def reset():
    """Xoá sạch trong bộ nhớ (cho kiểm thử). KHÔNG đụng tới tệp trên đĩa, và chặn
    luôn việc tự đọc tệp sau đó."""
    global _entries, _next_index, _alias, _cho_dong_bo, _da_nap, _ban
    with _lock:
        _entries = []
        _next_index = 1
        _alias = {}
        _cho_dong_bo = []
        _da_nap = True
        _ban = False
