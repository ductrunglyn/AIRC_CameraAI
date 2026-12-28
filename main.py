# import os
# import sys

# from modules.storage.main import main

# if __name__ == '__main__':
#     main()

from typing import Optional

from fastapi import FastAPI, Request, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from requests import request
from modules.storage.main import (
    start_recording,
    stop_recording,
    check_connection_url,
    get_ai_features,
    set_ai_features,
    probe_cameras,
    autostart_default_camera,
)
from modules.storage import greeting
from modules.storage import face_training
from modules.storage import face_capture
from modules.storage import stranger_sync

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)

@app.on_event("startup")
def on_startup():
    """Bật sẵn camera mặc định. Trang Watch Stream không còn nút Start/Stop nên
    phải luôn có một luồng đang chạy để mở trang là thấy hình ngay."""
    autostart_default_camera()
    stranger_sync.bat_dau()


@app.on_event("shutdown")
def on_shutdown():
    """Dừng quay tử tế khi tắt máy chủ.

    Không có hook này thì Ctrl-C giết luồng upload giữa chừng, đoạn đang quay dở
    mất hẳn và để lại một bản ghi không có video trong Video List.
    """
    try:
        stop_recording()
    except Exception as e:
        print(f"⚠️ Lỗi khi dừng quay lúc tắt máy chủ: {e}")
    stranger_sync.dung()


@app.post("/start")
async def start(request: Request):
    body = await request.json()
    camera_id = body.get("camera_id")
    connection_string = body.get("connection_string")

    status, detail = start_recording(
        camera_id, connection_string,
        is_main=bool(body.get("is_main")),
        camera_name=body.get("camera_name"),
    )

    if status == "started":
        return {"status": "started"}
    if status == "already_running":
        return {"status": "already_running"}

    # Camera unreachable / cannot open stream → surface a real error so the UI
    # shows a failure instead of silently displaying a blank/stale frame.
    # Đẩy nguyên văn lý do từ start_recording: webcam nội bộ, file và RTSP hỏng
    # vì những nguyên nhân khác nhau, báo chung một câu về RTSP là sai.
    raise HTTPException(
        status_code=502,
        detail=detail or "Không mở được camera.",
    )

@app.post("/stop")
async def stop(request: Request):
    """Dừng một camera, hoặc tất cả nếu không nói rõ camera nào.

    Body: {"camera_id": "..."} — bỏ trống thì dừng hết. Giữ cách gọi cũ (body
    rỗng = dừng hết) để phần giao diện sẵn có không phải sửa.
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    camera_id = (body or {}).get("camera_id")
    stop_recording(camera_id)
    return {"status": "stopped", "camera_id": camera_id}


@app.get("/recognition/stats")
def recognition_stats(reset: bool = False):
    """Vì sao nhận diện lâu — trả lời bằng số đo, không phải cảm giác.

    Ba nguyên nhân khác hẳn nhau và cách chữa ngược nhau, xem chú thích ở
    modules/multi_task/face_tracker.py. Gọi kèm ?reset=true để đếm lại từ đầu
    trước khi thử một tình huống cụ thể.
    """
    from modules.multi_task import face_tracker
    from modules.storage.main import running_cameras

    st = face_tracker.stats_reset() if reset else face_tracker.stats_snapshot()
    import time as _t
    cams = []
    for c in running_cameras():
        dur = max(_t.time() - (c["started_at"] or _t.time()), 1e-6)
        cams.append({"camera": c["camera_name"], "fps": round(c["frames"] / dur, 1)})
    return {"status": "ok", "recognition": st, "cameras": cams}


@app.get("/strangers")
def strangers_snapshot():
    """Sổ người lạ: bao nhiêu người, ai mới thấy gần đây, còn bao nhiêu thay đổi
    chưa báo được cho backend."""
    from modules.multi_task import stranger_registry
    return {"status": "ok", **stranger_registry.snapshot()}


@app.post("/strangers/consolidate")
async def strangers_consolidate():
    """Gom ngay, khỏi chờ vòng 5 phút (vd. vừa ghi danh xong một người từng là
    người lạ)."""
    moi, da_gui = await run_in_threadpool(stranger_sync.chay_mot_lan)
    return {"status": "ok", "changes": moi, "synced": da_gui}


@app.post("/strangers/samples")
async def strangers_samples(request: Request):
    """Chấm và chọn bộ ảnh mẫu huấn luyện cho các người lạ (trang Duyệt người lạ).

    Body: {"labels": {"Stranger 14": [url, ...], ...}}
    Mỗi ảnh chỉ tải và chấm một lần (nhớ theo URL), nên gọi lại rẻ.
    """
    from modules.storage import stranger_samples

    body = await request.json()
    nhan = (body or {}).get("labels") or {}

    # Tâm tính từ CHÍNH các ảnh đã lưu, không lấy tâm trong sổ người lạ: sổ chỉ giữ
    # vector của khung hình lúc camera vừa chốt "người lạ" — thường xa, mờ, nghiêng.
    # Đo ngày 2/10/2026: tâm sổ của Người lạ 34–37 chỉ giống ảnh mặt đã lưu của
    # chính họ 0,08–0,15, nên mọi ảnh bị loại "không giống phần còn lại".
    def chay():
        return {lab: stranger_samples.chon_mau(lab, urls) for lab, urls in nhan.items()}

    return {"status": "ok", "results": await run_in_threadpool(chay)}


@app.post("/faces/best")
async def faces_best(request: Request):
    """Chọn ảnh mặt ĐẸP NHẤT cho từng người — dùng cho mail báo cáo hằng ngày.

    Body: {"groups": {"<khoá người>": [url, ...], ...}}
    Trả về {"results": {"<khoá>": {"url", "q", "ok", "ly_do"} | null}}

    Điểm chất lượng của trang Duyệt người lạ (độ tin × chính diện × cỡ mặt), nhân
    thêm độ nét đo ở cùng một cỡ và phạt ảnh nhoè chuyển động — xem
    modules/storage/best_face.py. Ảnh đạt chất lượng luôn hơn ảnh không đạt.
    """
    from modules.storage import best_face, stranger_samples

    body = await request.json()
    nhom = (body or {}).get("groups") or {}

    def chay():
        kq = {k: best_face.chon(urls, stranger_samples.danh_gia_url) for k, urls in nhom.items()}
        stranger_samples.luu()
        return kq

    return {"status": "ok", "results": await run_in_threadpool(chay)}


@app.post("/strangers/promote")
async def strangers_promote(request: Request):
    """Quản trị viên đã duyệt người lạ thành người đã biết. Body: {"label", "name"}."""
    from modules.multi_task import stranger_registry

    body = await request.json()
    label, ten = (body or {}).get("label"), (body or {}).get("name")
    if not label or not ten:
        raise HTTPException(status_code=422, detail="Cần 'label' và 'name'.")
    stranger_registry.chuyen_thanh(label, ten)
    return {"status": "ok", "label": label, "name": ten}


@app.post("/strangers/forget")
async def strangers_forget(request: Request):
    """Quản trị viên đã XOÁ người lạ. Body: {"label"}."""
    from modules.multi_task import stranger_registry

    body = await request.json()
    label = (body or {}).get("label")
    if not label:
        raise HTTPException(status_code=422, detail="Cần 'label'.")
    return {"status": "ok", "removed": stranger_registry.quen(label)}


@app.post("/strangers/rematch")
async def strangers_rematch(request: Request):
    """NHẬN DIỆN LẠI người lạ trong lịch sử bằng chính model đang dùng.

    Body: {"labels": {"Stranger 22": [url ảnh mặt đã lưu, ...]}}

    Mỗi ảnh mặt đã lưu được đưa qua đúng phép nhận diện camera dùng lúc quay
    (face_identity.match: điểm ≥ 0,40 và hơn người thứ hai ≥ 0,08) — kể cả ảnh bị
    bộ lọc chất lượng của trang Duyệt loại, vì đây là hỏi "model nhận ra ai", không
    phải chọn ảnh để huấn luyện. Một nhãn được gom về một người khi QUÁ NỬA số ảnh
    có khuôn mặt được model nhận ra là người đó.

    Không dùng tâm trong sổ người lạ: sổ chỉ giữ vector của MỘT khung hình lúc
    camera chốt "người lạ" (thường xa, mờ, nghiêng). Đo ngày 2/10/2026: tâm sổ của
    Người lạ 34–37 chỉ giống ảnh đã lưu của chính họ 0,08–0,15, trong khi ảnh đó
    giống Người cũ 1 tới 0,67–0,81 — nên lần gom đầu bỏ sót họ.
    """
    from collections import Counter
    from modules.multi_task import face_identity
    from modules.storage import stranger_samples

    body = await request.json()
    nhan = (body or {}).get("labels") or {}

    def chay():
        kho = face_identity.get_store()
        if not len(getattr(kho, "names", [])):
            return {}
        khop = {}
        for lab, urls in nhan.items():
            ket = [stranger_samples.danh_gia_url(u) for u in urls[:30]]
            co_mat = [r for r in ket if r.get("emb") is not None]
            if not co_mat:
                continue
            nhan_ra = [kho.match(r["emb"]) for r in co_mat]
            phieu = Counter(ten for ten, _d, _g in nhan_ra if ten)
            if not phieu:
                continue
            ten, so = phieu.most_common(1)[0]
            if so * 2 <= len(co_mat):
                continue  # chưa quá nửa số ảnh — chưa chắc
            diem = [d for t, d, _g in nhan_ra if t == ten]
            khop[lab] = {"name": ten, "score": round(sum(diem) / len(diem), 3),
                         "votes": so, "faces": len(co_mat)}
        stranger_samples.luu()
        return khop

    return {"status": "ok", "matches": await run_in_threadpool(chay)}


@app.post("/strangers/rematch_rows")
async def strangers_rematch_rows(request: Request):
    """Nhận diện lại TỪNG LƯỢT người lạ (không gộp theo nhãn) — xem
    modules/storage/appearance_rematch.py.

    Body: {"rows": [{"id": "<_id lượt>", "anh": [url ảnh mặt, ...]}]}
    Trả về {"matches": {"<_id>": {"name", "score", "votes", "faces"}}}
    """
    from modules.storage import appearance_rematch

    body = await request.json()
    rows = (body or {}).get("rows") or []
    return {"status": "ok", "matches": await run_in_threadpool(appearance_rematch.nhan_dien_cac_luot, rows)}


@app.post("/strangers/scan_video")
async def strangers_scan_video(request: Request):
    """Rà soát các lượt người lạ của MỘT video bằng toàn bộ khuôn mặt trong đoạn họ
    xuất hiện (xem modules/storage/video_audit.py).

    Body: {"video_url", "real_seconds", "rows": [{"id", "tu", "den", "anh": [...], "them_anh": 0}]}
    """
    from modules.storage import video_audit

    body = await request.json()
    if not isinstance(body, dict) or not body.get("video_url"):
        raise HTTPException(status_code=422, detail="Cần 'video_url'.")
    return await run_in_threadpool(
        video_audit.quet_video, body["video_url"], float(body.get("real_seconds") or 0), body.get("rows") or [])


@app.post("/strangers/cluster")
async def strangers_cluster(request: Request):
    """Người lạ nào thật ra là CÙNG một người lạ khác?

    Body: {"labels": {"Stranger 31": [url...], ...}}. Trả về [{"from", "to", "score"}]
    — luôn gộp nhãn số LỚN vào nhãn số NHỎ (cũ hơn), như sổ người lạ.

    LIÊN KẾT TRUNG BÌNH trên từng ảnh mặt (10/11/2026), không so tâm và không gộp
    dây chuyền — xem modules/storage/stranger_split.py.
    """
    import re
    import numpy as np
    from modules.storage import stranger_samples, stranger_split

    body = await request.json()
    nhan = (body or {}).get("labels") or {}

    def chay():
        labs, nhom = [], []
        for lab, urls in nhan.items():
            vs = [r["emb"] for r in (stranger_samples.danh_gia_url(u) for u in urls[:30]) if r.get("emb") is not None]
            if vs:
                labs.append(lab)
                nhom.append(vs)
        stranger_samples.luu()
        if len(labs) < 2:
            return []
        so = lambda l: int(re.sub(r"\D", "", l) or 0)
        gop = []
        for c in stranger_split.cum_trung_binh(nhom, stranger_split.NGUONG_GOP):
            if len(c) < 2:
                continue
            giu = min((labs[i] for i in c), key=so)
            gi = labs.index(giu)
            for i in c:
                if labs[i] == giu:
                    continue
                A = np.stack([v / np.linalg.norm(v) for v in nhom[i]])
                B = np.stack([v / np.linalg.norm(v) for v in nhom[gi]])
                gop.append({"from": labs[i], "to": giu, "score": round(float((A @ B.T).mean()), 3)})
        return gop

    return {"status": "ok", "merges": await run_in_threadpool(chay)}


@app.post("/strangers/resync")
async def strangers_resync(request: Request):
    """TÁCH nhãn người lạ bị trộn nhiều người, và đặt lại bộ mẫu của sổ người lạ
    theo đúng các ảnh mặt đã lưu (10/11/2026 — xem stranger_split.py).

    Body: {"labels": {"Stranger 43": [{"id": "<_id lượt>", "anh": [url...]}, ...]}}
          (lượt CŨ NHẤT trước)
    Trả về {"splits": [{"from", "to", "ids": [...]}], "reseeded": số nhãn}
    """
    from modules.multi_task import stranger_registry
    from modules.storage import stranger_samples, stranger_split

    body = await request.json()
    nhan = (body or {}).get("labels") or {}

    def chay():
        tach, dat = [], 0
        for lab, rows in nhan.items():
            danh_gia = [[stranger_samples.danh_gia_url(u) for u in (r.get("anh") or [])[:5]] for r in rows]
            embs = [[d["emb"] for d in ds if d.get("emb") is not None] for ds in danh_gia]
            # Mẫu cho sổ: ưu tiên ảnh đạt chất lượng; lượt không có tấm đạt thì dùng hết.
            mau = [[d["emb"] for d in ds if d.get("emb") is not None and d.get("ok")] or e
                   for ds, e in zip(danh_gia, embs)]
            chinh, phu = stranger_split.tach_nhan(embs)
            for c in phu:
                moi = stranger_registry.nhan_moi([v for i in c for v in mau[i]])
                if moi:
                    tach.append({"from": lab, "to": moi, "ids": [str(rows[i].get("id")) for i in c]})
            if stranger_registry.dat_mau(lab, [v for i in chinh for v in mau[i]]):
                dat += 1
        stranger_registry.luu()
        stranger_samples.luu()
        return {"splits": tach, "reseeded": dat}

    return {"status": "ok", **(await run_in_threadpool(chay))}


@app.post("/cameras/main")
async def cameras_set_main(request: Request):
    """Đổi camera chính khi đang chạy. Body: {"camera_id": "..."}.

    Backend gọi vào đây ngay sau khi lưu cờ is_main, để không phải khởi động lại
    máy chủ AI mới thấy thay đổi.
    """
    from modules.storage.main import set_main_camera

    body = await request.json()
    camera_id = (body or {}).get("camera_id")
    if not camera_id:
        raise HTTPException(status_code=422, detail="Cần 'camera_id'.")
    cam = set_main_camera(camera_id)
    return {"status": "ok", "camera": cam}


@app.post("/cameras/rename")
async def cameras_rename(request: Request):
    """Cập nhật tên/mã camera đang chạy sau khi backend dồn mã.
    Body: {"cameras": [{"camera_id": "...", "camera_name": "CAM004 - HUB CamUSB 1"}]}
    """
    from modules.storage.main import rename_camera

    body = await request.json()
    doi = [rename_camera(c.get("camera_id"), c.get("camera_name"))
           for c in (body or {}).get("cameras", [])]
    return {"status": "ok", "renamed": [c for c in doi if c]}


@app.get("/cameras/running")
def cameras_running():
    """Các camera đang nhận diện ngay lúc này, kèm số khung hình đã xử lý."""
    from modules.storage.main import running_cameras

    ds = running_cameras()
    return {"status": "ok", "count": len(ds), "cameras": ds}

@app.get("/check_connection")
def check_connection(url: str):
    return check_connection_url(url)


@app.post("/check_cameras")
async def check_cameras(request: Request):
    """Kiểm tra hàng loạt camera xem cái nào đang mở được.

    Body: {"cameras": [{"camera_id": str, "connection_string": str}, ...]}
    """
    body = await request.json()
    cameras = body.get("cameras") if isinstance(body, dict) else None
    if not isinstance(cameras, list):
        raise HTTPException(status_code=422, detail="Cần trường 'cameras' là một mảng.")
    # probe=false: chỉ báo camera đang chạy / đang được giữ, không mở thử cái nào.
    probe = body.get("probe", True) is not False
    # Dò camera RTSP hỏng mất tới 5 giây mỗi cái — chạy ngoài luồng chính.
    return {"status": "ok", "results": await run_in_threadpool(probe_cameras, cameras, probe=probe)}


@app.get("/cameras/devices")
def camera_devices(refresh: bool = False):
    """Bảng đối chiếu số camera trong cấu hình <-> thiết bị thật đang cắm.

    Cần có vì con số trong cơ sở dữ liệu không tự nói nó là camera nào. Khi hình
    hiện lên không phải camera mong đợi, đây là chỗ nhìn ra ngay: số logic 0 đang
    trỏ vào thiết bị tên gì.
    """
    from modules.storage import mac_cameras

    if refresh:
        mac_cameras.list_devices(force=True)
    return {"status": "ok", **mac_cameras.describe()}


@app.post("/cameras/calibrate")
def camera_calibrate():
    """Đo lại xem mỗi số camera ứng với thiết bị nào.

    Phải dừng quay trước khi đo, vì đo là mở lần lượt TỪNG camera — thiết bị đang
    bận sẽ mở hỏng và bị bỏ sót khỏi bảng đối chiếu. Quay lại camera cũ sau khi đo.
    """
    import time as _t

    from modules.storage import mac_cameras
    from modules.storage.main import running_cameras, start_recording

    cu = running_cameras()
    if cu:
        stop_recording()
        _t.sleep(1.5)

    ket_qua = mac_cameras.calibrate()

    for c in cu:
        start_recording(c["camera_id"], c["connection_string"],
                        is_main=c["is_main"], camera_name=c["camera_name"])
    return {**ket_qua, "so_camera_bat_lai": len(cu)}


@app.get("/health")
def health():
    """Sức khoẻ thật của máy chủ AI, dành cho công cụ giám sát.

    Trả 503 khi mô hình chưa nạp được. Đây là điểm mấu chốt: ngày 14/8 mô hình nạp
    hỏng nhưng máy chủ vẫn khởi động và mọi endpoint vẫn trả 200, nên nhận diện
    chết suốt nhiều giờ mà không công cụ nào phát hiện ra. Sức khoẻ phải phản ánh
    việc dịch vụ CÒN LÀM ĐƯỢC VIỆC, không phải việc tiến trình còn sống.
    """
    from fastapi.responses import JSONResponse

    from modules.storage import main as storage_main

    models_ready = getattr(storage_main, "MODELS_READY", False)

    try:
        storage_main.redis_client.ping()
        redis_ok, redis_detail = True, "PONG"
    except Exception as e:
        redis_ok, redis_detail = False, str(e)

    # Camera đang quay hay không KHÔNG quyết định sức khoẻ: dừng camera là hành
    # động hợp lệ của người dùng, không phải sự cố.
    dang_chay = storage_main.running_cameras()
    streaming = bool(dang_chay)
    chinh = next((c for c in dang_chay if c["is_main"]), None)

    body = {
        "status": "ok" if models_ready else "down",
        "checks": {
            "models": {"ok": models_ready, "detail": "đã nạp" if models_ready else "NẠP THẤT BẠI"},
            "redis": {"ok": redis_ok, "detail": redis_detail},
        },
        "streaming": streaming,
        "camera": chinh["camera_id"] if chinh else (dang_chay[0]["camera_id"] if dang_chay else None),
        "cameras_running": len(dang_chay),
    }
    return JSONResponse(status_code=200 if models_ready else 503, content=body)


@app.get("/features")
def features_get():
    """Trạng thái hiện tại của các công tắc mô hình AI.

    Kèm `models_ready`: công tắc bật KHÔNG có nghĩa là mô hình đã nạp được. Ngày
    14/8 mô hình nạp hỏng mà endpoint này vẫn trả 200 với face=true, nên mọi lần
    kiểm tra sức khoẻ đều báo bình thường trong khi nhận diện đã chết. Có cờ này
    thì một lệnh curl là phát hiện ra.
    """
    from modules.storage import main as storage_main

    return {
        "status": "ok",
        "features": get_ai_features(),
        "models_ready": getattr(storage_main, "MODELS_READY", False),
        # Tính năng khoá ở mã nguồn, không bật được qua API (hiện: phân tích hành vi).
        "locked": storage_main.tinh_nang_bi_khoa(),
    }


@app.post("/features")
async def features_set(request: Request):
    """Bật/tắt từng phần của mô hình ngay khi đang chạy, không cần dừng camera.

    Body: {"face", "person", "action", "greet"} kiểu bool — gửi khoá nào đổi khoá đó.
    "action": true bị từ chối (403): phân tích hành vi đã khoá ở mã nguồn.
    """
    from modules.storage import main as storage_main

    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(status_code=422, detail="Body phải là một object JSON.")
    try:
        return {"status": "ok", "features": set_ai_features(body)}
    except storage_main.TinhNangDaKhoa as e:
        raise HTTPException(status_code=403, detail=str(e))


@app.get("/greetings")
def greetings_recent(after: Optional[int] = None, limit: int = 10):
    """Các câu chào mới phát sinh.

    Không truyền `after` thì chỉ trả về id hiện tại — trang web gọi một lần lúc
    mở để lấy mốc, tránh đọc lại toàn bộ câu chào cũ.
    """
    return {"status": "ok", **greeting.recent(after=after, limit=limit)}


@app.get("/greetings/audio/{token}")
def greetings_audio(token: str):
    """File WAV của một câu chào, để trình duyệt phát cho người xem từ xa."""
    path = greeting.audio_path(token)
    if not path:
        raise HTTPException(status_code=404, detail="Không tìm thấy file âm thanh.")
    # Câu chào giống nhau luôn cho ra cùng một mã, nên cho phép trình duyệt lưu lại.
    return FileResponse(path, media_type="audio/wav", headers={"Cache-Control": "public, max-age=86400"})


@app.post("/greetings/test")
async def greetings_test(request: Request):
    """Phát thử một câu chào mà không cần đứng trước camera.

    Body: {"full_name": "Pham Van Son", "lang": "vi"|"en"} — bỏ trống full_name thì
    đọc câu chào người lạ, bỏ trống lang thì theo quy tắc bình thường.
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    if not isinstance(body, dict):
        body = {}
    return {
        "status": "ok",
        "greeting": greeting.speak_now(body.get("full_name"), body.get("lang")),
    }


@app.post("/greetings/reload")
def greetings_reload():
    """Nạp lại greeting_names.json và danh sách người trong CSDL."""
    return {"status": "ok", **greeting.reload_config()}


@app.get("/greetings/settings")
def greetings_settings():
    """Thời gian chờ trước khi chào lại cùng một người."""
    return {"status": "ok", **greeting.get_settings()}


@app.post("/greetings/settings")
async def greetings_settings_update(request: Request):
    """Đổi thời gian chào lại. Body: {"cooldown": 90, "cooldown_unknown": 60}

    Tính bằng GIÂY. Giá trị ngoài khoảng cho phép bị kẹp về biên chứ không báo lỗi:
    người dùng gõ nhầm một số quá lớn thì nhận lại con số đã kẹp và thấy ngay trên
    giao diện, tốt hơn là một thông báo lỗi rồi không đổi được gì.
    """
    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(status_code=422, detail="Body phải là JSON object.")
    if body.get("cooldown") is None and body.get("cooldown_unknown") is None:
        raise HTTPException(status_code=422, detail="Cần 'cooldown' hoặc 'cooldown_unknown'.")
    try:
        return {"status": "ok", **greeting.update_settings(
            cooldown=body.get("cooldown"),
            cooldown_unknown=body.get("cooldown_unknown"),
        )}
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="Giá trị phải là số giây.")


@app.get("/face/centroids")
def face_centroids():
    """Tâm đặc trưng của từng người quen, cho app điện thoại (mobile/) tự so khớp.

    CHỈ ĐỌC. Backend chỉ chuyển tiếp cho người đã đăng nhập (/api/face/mobile-bank);
    cổng 1102 không mở ra ngoài. Mỗi người một vector 512 chiều đã chuẩn hoá
    (float32 little-endian, base64) — tâm, không phải ảnh hay từng mẫu — cùng
    ngưỡng và cách biệt mà máy AI dùng, để app quyết định y như máy AI.
    """
    import base64
    from modules.multi_task import face_identity as fi
    kho = fi.IdentityStore()
    return {
        "names": list(kho.names),
        "centroids": base64.b64encode(kho.centroids.astype("<f4").tobytes()).decode("ascii"),
        "dim": int(kho.centroids.shape[1]) if kho.centroids.ndim == 2 else 512,
        "threshold": fi.MATCH_THRESHOLD,
        "margin": fi.MATCH_MARGIN,
        "loaded_at": kho.loaded_at,
    }


@app.get("/face/status")
def face_status():
    """Model nhận diện đang biết những ai, mỗi người bao nhiêu mẫu."""
    return {"status": "ok", **face_training.bank_summary()}


@app.post("/face/enroll")
async def face_enroll(request: Request):
    """TRAIN THÊM một người — chỉ tính đặc trưng cho ảnh mới của riêng người đó.

    Body: {"person_id": "..."} hoặc {"full_name": "..."}
    Đặc trưng của những người khác lấy từ kho, không tính lại.
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    if not isinstance(body, dict) or not (body.get("person_id") or body.get("full_name")):
        raise HTTPException(status_code=422, detail="Cần 'person_id' hoặc 'full_name'.")

    result = face_training.enroll_person(body.get("person_id"), body.get("full_name"))
    if result.get("status") in ("error", "insufficient"):
        raise HTTPException(status_code=422, detail=result.get("detail"))
    return result


@app.post("/face/retrain")
async def face_retrain(request: Request):
    """TRAIN LẠI TOÀN BỘ từ đầu — chậm, chỉ chạy khi bấm nút trên trang quản trị.

    Body (tuỳ chọn): {"drop_legacy": false}
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    drop_legacy = bool(body.get("drop_legacy")) if isinstance(body, dict) else False
    return face_training.retrain_all(drop_legacy=drop_legacy)


@app.post("/face/from_video")
async def face_from_video(request: Request):
    """Tách khuôn mặt từ một video đã upload rồi lưu thành ảnh huấn luyện.

    Body: {"person_id": "...", "video_url": "https://...", "max_faces": 40}
    """
    body = await request.json()
    if not isinstance(body, dict) or not body.get("person_id") or not body.get("video_url"):
        raise HTTPException(status_code=422, detail="Cần 'person_id' và 'video_url'.")
    # run_in_threadpool: tách mặt mất cả chục giây. Gọi thẳng trong hàm async là
    # chặn luôn vòng sự kiện của cả máy chủ — trong lúc đó không nhận được lệnh
    # nào khác, kể cả lệnh bắt đầu quay người kế tiếp.
    try:
        result = await run_in_threadpool(
            face_capture.faces_from_video_url,
            body["person_id"], body["video_url"], int(body.get("max_faces") or face_capture.MAX_FACES)
        )
    except face_capture.VideoBiTuChoi as e:
        # Lời giải thích đã viết cho admin đọc — đừng bọc thêm "Không xử lý được video".
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Không xử lý được video: {e}")
    if not result.get("faces"):
        raise HTTPException(status_code=422, detail="Không tìm thấy khuôn mặt nào trong video.")
    return {"status": "ok", **result}


@app.post("/face/from_camera")
async def face_from_camera(request: Request):
    """Quay trực tiếp từ một camera của hệ thống rồi tách khuôn mặt.

    Body: {"person_id": "...", "connection_string": "...", "seconds": 8}
    Dùng cho camera RTSP mà trình duyệt không mở được.
    """
    body = await request.json()
    if not isinstance(body, dict) or not body.get("person_id") or not body.get("connection_string"):
        raise HTTPException(status_code=422, detail="Cần 'person_id' và 'connection_string'.")

    result = face_capture.capture_from_camera(
        body["person_id"], body["connection_string"], int(body.get("seconds") or 8)
    )
    if result.get("status") != "ok":
        raise HTTPException(status_code=422, detail=result.get("detail", "Không chụp được."))
    return result


@app.post("/face/record/start")
async def face_record_start(request: Request):
    """Bắt đầu quay khuôn mặt từ một camera của hệ thống, có xem trước trực tiếp.

    Body: {"person_id": "...", "connection_string": "..."}
    Camera đang phát trực tiếp sẽ được dừng lại để nhả thiết bị.
    """
    body = await request.json()
    if not isinstance(body, dict) or not body.get("person_id") or not body.get("connection_string"):
        raise HTTPException(status_code=422, detail="Cần 'person_id' và 'connection_string'.")

    result = await run_in_threadpool(
        face_capture.start_session, body["person_id"], body["connection_string"],
        khung_doc=bool(body.get("khung_doc")), owner="web",
    )
    if result.get("status") != "ok":
        raise HTTPException(status_code=422, detail=result.get("detail", "Không mở được camera."))
    return result


@app.post("/face/record/preview")
async def face_record_preview(request: Request):
    """Mở camera để XEM TRƯỚC (chưa ghi) — gọi khi mở hộp thoại lấy dữ liệu khuôn mặt.

    Body: {"person_id": "...", "connection_string": "...", "khung_doc": true}
    run_in_threadpool: mở camera mất vài giây (dừng luồng giám sát, chờ nhả thiết
    bị, mở lại). Chạy thẳng trong hàm async là chặn cả máy chủ trong lúc đó.
    """
    body = await request.json()
    if not isinstance(body, dict) or not body.get("person_id") or not body.get("connection_string"):
        raise HTTPException(status_code=422, detail="Cần 'person_id' và 'connection_string'.")
    result = await run_in_threadpool(
        face_capture.mo_xem_truoc, body["person_id"], body["connection_string"],
        khung_doc=bool(body.get("khung_doc")), owner="web",
    )
    if result.get("status") != "ok":
        raise HTTPException(status_code=422, detail=result.get("detail", "Không mở được camera."))
    return result


@app.post("/face/record/begin")
async def face_record_begin(request: Request):
    """Bắt đầu GHI trên camera đang xem trước. Body: {"person_id": "..."}"""
    try:
        body = await request.json()
    except Exception:
        body = {}
    person_id = body.get("person_id") if isinstance(body, dict) else None
    result = await run_in_threadpool(face_capture.bat_dau_ghi, person_id)
    if result.get("status") != "ok":
        raise HTTPException(status_code=422, detail=result.get("detail", "Không bắt đầu quay được."))
    return result


@app.get("/face/record/status")
def face_record_status():
    return {"status": "ok", **face_capture.session_status()}


@app.post("/face/record/stop")
async def face_record_stop(request: Request):
    """Dừng quay. {"save": false} để huỷ đoạn vừa quay (quá giờ / bấm huỷ).

    {"defer": true}: chỉ dừng camera, trả mã phiếu ngay; tách mặt gọi sau bằng
    /face/record/process.
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    save = bool(body.get("save", True)) if isinstance(body, dict) else True
    defer = bool(body.get("defer", False)) if isinstance(body, dict) else False
    # giu_xem: dừng ghi nhưng giữ camera mở cho hình xem trước chạy tiếp.
    giu_xem = bool(body.get("giu_xem", False)) if isinstance(body, dict) else False

    result = await run_in_threadpool(face_capture.stop_session, save=save, defer=defer, giu_xem=giu_xem)
    if result.get("status") == "error":
        raise HTTPException(status_code=422, detail=result.get("detail"))
    return result


@app.post("/face/record/process")
async def face_record_process(request: Request):
    """Tách mặt cho một đoạn quay đã dừng bằng defer.

    Body: {"token": "...", "person_id": "..."}
    """
    body = await request.json()
    if not isinstance(body, dict) or not body.get("token") or not body.get("person_id"):
        raise HTTPException(status_code=422, detail="Cần 'token' và 'person_id'.")
    result = await run_in_threadpool(face_capture.process_deferred, body["token"], body["person_id"])
    if result.get("status") != "ok":
        raise HTTPException(status_code=422, detail=result.get("detail", "Không xử lý được đoạn quay."))
    return result


@app.post("/face/forget")
async def face_forget(request: Request):
    """Gỡ một người ra khỏi model."""
    body = await request.json()
    name = body.get("full_name") if isinstance(body, dict) else None
    if not name:
        raise HTTPException(status_code=422, detail="Cần 'full_name'.")
    result = face_training.forget_person(name)
    if result.get("status") == "error":
        raise HTTPException(status_code=422, detail=result.get("detail"))
    return result


# ==========================  Ghi danh không chạm  ==========================
#
# Phiên do máy trạng thái trong modules/enroll/session.py điều khiển; nó tự chạy
# theo khung hình từ camera. Các endpoint dưới đây chỉ để mở phiên, xem tiến trình
# và cấp những thông tin chưa lấy tự động được.

@app.get("/enroll/status")
def enroll_status():
    from modules.enroll import session as enroll_session

    return enroll_session.get_session().status()


@app.get("/enroll/audio/{camera_code}")
def enroll_audio(camera_code: str, connection_string: Optional[str] = None):
    """Camera này có loa và micro không.

    Giao diện gọi TRƯỚC khi mở phiên, để báo ngay thay vì cho người dùng bắt đầu
    rồi mới phát hiện không có tiếng.
    """
    from modules.enroll import devices

    endpoint = devices.audio_for(camera_code, connection_string)
    return {"status": "ok", **endpoint.as_dict()}


@app.post("/enroll/arm")
async def enroll_arm(request: Request):
    """Mở phiên ở camera đang có quản trị viên đứng trước.

    Body: {"camera_code": "CAM001", "connection_string": "0", "admin_name": "..."}
    """
    from modules.enroll import session as enroll_session

    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(status_code=422, detail="Body phải là JSON object.")
    camera_code = body.get("camera_code")
    if not camera_code:
        raise HTTPException(status_code=422, detail="Cần 'camera_code'.")
    return enroll_session.get_session().arm(
        camera_code,
        body.get("connection_string"),
        body.get("admin_name"),
    )


@app.post("/enroll/cancel")
def enroll_cancel():
    from modules.enroll import session as enroll_session

    return enroll_session.get_session().cancel()


@app.post("/enroll/identity")
async def enroll_identity(request: Request):
    """Cấp tên và ngày sinh cho phiên đang chờ.

    Giai đoạn A-B nhận từ giao diện web. Giai đoạn C-D, nhận dạng giọng nói và đọc
    căn cước sẽ gọi ĐÚNG hàm này — máy trạng thái không phân biệt nguồn.
    """
    from modules.enroll import session as enroll_session

    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(status_code=422, detail="Body phải là JSON object.")
    result = enroll_session.get_session().supply_identity(
        body.get("full_name"),
        body.get("birth_date"),
        body.get("source", "manual"),
    )
    if result.get("status") == "error":
        raise HTTPException(status_code=422, detail=result.get("detail"))
    return result


@app.post("/enroll/answer")
async def enroll_answer(request: Request):
    """Trả lời có/không cho bước đang chờ. Body: {"value": true}"""
    from modules.enroll import session as enroll_session

    body = await request.json()
    if not isinstance(body, dict) or "value" not in body:
        raise HTTPException(status_code=422, detail="Cần 'value' là true hoặc false.")
    return enroll_session.get_session().answer(bool(body["value"]))


@app.get("/enroll/history")
def enroll_history(limit: int = 50):
    """Nhật ký các phiên ghi danh, mới nhất trước.

    Đây là thứ để tra khi có sự cố: phiên nào chạy lúc nào, ở camera nào, ai duyệt,
    kết thúc ra sao, tạo ra hồ sơ nào.
    """
    from modules.enroll import history

    return {
        "status": "ok",
        "summary": history.summary(),
        "sessions": history.recent(limit),
    }


@app.get("/enroll/calibrate")
def enroll_calibrate():
    """Đọc tỉ lệ hướng mặt tức thời trên khung hình mới nhất.

    Dùng để chốt hai ngưỡng ngước lên / cúi xuống, thứ chưa đo được từ kho ảnh có
    sẵn: đứng trước camera, lần lượt nhìn thẳng, ngước, cúi, quay trái, quay phải
    và ghi lại số ở mỗi tư thế, rồi đặt lại bằng biến môi trường
    ENROLL_POSE_V_UP / ENROLL_POSE_V_DOWN.
    """
    import cv2
    import numpy as np

    from modules.enroll import pose
    from modules.multi_task import face_engine

    raw = redis_client.get("latest_frame")
    if not raw:
        raise HTTPException(status_code=409, detail="Chưa có khung hình nào. Hãy bật camera trước.")

    frame = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise HTTPException(status_code=409, detail="Không giải mã được khung hình.")

    faces = face_engine.get_engine().detect(frame)
    out = []
    for box, landmarks, score in faces:
        r = pose.ratios(landmarks, box)
        out.append({
            "box": [int(v) for v in box],
            "score": round(float(score), 3),
            "horizontal": None if r is None else round(r[0], 4),
            "vertical": None if r is None else round(r[1], 4),
            "direction": pose.classify(landmarks, box),
        })
    return {
        "status": "ok",
        "faces": out,
        "thresholds": {
            "h_turn": pose.H_TURN,
            "h_straight": pose.H_STRAIGHT,
            "v_up": pose.V_UP,
            "v_down": pose.V_DOWN,
            "v_front": [pose.V_FRONT_MIN, pose.V_FRONT_MAX],
        },
    }
