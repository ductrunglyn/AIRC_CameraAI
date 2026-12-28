"""Máy trạng thái của luồng ghi danh không chạm.

Đây là phần điều phối: nó không tự nhận diện gì cả, chỉ nhận TÍN HIỆU rồi quyết
định bước tiếp theo, đọc lời hướng dẫn ra loa, và gọi những thứ đã có sẵn (quay
video, tách mặt, huấn luyện).

TÍN HIỆU VÀO — mỗi loại đến từ một nguồn khác nhau, và chính vì tách bạch như vậy
nên thay nguồn không phải sửa máy trạng thái:

    khuôn mặt   observe()      từ vòng lặp khung hình của camera
    cử chỉ      observe()      MediaPipe, chỉ bật ở đúng bước cần
    danh tính   supply_identity()   giai đoạn A-B: admin nhập từ web
                                    giai đoạn C-D: giọng nói hoặc căn cước
    có/không    answer()       cử chỉ, hoặc gọi từ web

VÌ SAO MỖI BƯỚC ĐỀU CÓ HẠN GIỜ
Phiên ghi danh chiếm camera. Treo giữa chừng nghĩa là camera đó ngừng giám sát cho
tới khi có người để ý — chuyện có thể không xảy ra suốt đêm. Mọi bước vì vậy đều
có hạn giờ và đều tự huỷ về IDLE.

QUYỀN DUYỆT NẰM Ở KHUÔN MẶT
Bước duyệt huấn luyện đòi thấy mặt quản trị viên trong khung hình ngay lúc đó, chứ
không tin vào việc "lúc nãy có thấy". Giọng nói không chứng minh được người nói là
ai; khuôn mặt thì hệ thống này nhận rất chắc.
"""
import os
import threading
import time

from modules.enroll import devices, gesture, history, pose, prompts, voice

# Tên người được coi là quản trị viên. Khớp theo tên trong kho khuôn mặt.
#
# Đây là chỗ tạm: quyền hạn đúng ra phải đọc từ vai trò của TÀI KHOẢN, nhưng bảng
# "người" và bảng "tài khoản" hiện không có trường nào nối với nhau. Khai bằng tên
# (ENROLL_ADMIN_NAMES trong modules/.env, cách nhau dấu phẩy; để trống thì không ai mở
# được phiên ghi danh tự động) là bước đi được ngay và sửa được bằng cấu hình; khi nào thêm liên kết
# người ↔ tài khoản thì thay chỗ này bằng phép tra vai trò.
ADMIN_NAMES = [
    n.strip().lower()
    for n in os.environ.get("ENROLL_ADMIN_NAMES", "").split(",")
    if n.strip()
]

IDLE = "idle"
ARMED = "armed"
BRIEFING = "briefing"
STAGING = "staging"
CAPTURE = "capture"
IDENTITY = "identity"
CONFIRM = "confirm"
APPROVE = "approve"
TRAINING = "training"
VERIFY = "verify"
DONE = "done"
CANCELLED = "cancelled"

# Hạn giờ từng bước, tính bằng giây.
TIMEOUTS = {
    ARMED: float(os.environ.get("ENROLL_T_ARMED", "20")),
    BRIEFING: 60.0,
    STAGING: float(os.environ.get("ENROLL_T_STAGING", "90")),
    CAPTURE: float(os.environ.get("ENROLL_T_CAPTURE", "75")),
    IDENTITY: float(os.environ.get("ENROLL_T_IDENTITY", "180")),
    CONFIRM: float(os.environ.get("ENROLL_T_CONFIRM", "60")),
    APPROVE: float(os.environ.get("ENROLL_T_APPROVE", "90")),
    TRAINING: 300.0,
    VERIFY: 30.0,
}

# Quay đủ MIN_ANGLES góc rồi thì chờ thêm bao lâu nữa cho góc cuối cùng.
#
# VÌ SAO CÓ HAI MỐC CHỨ KHÔNG PHẢI MỘT
# Người quay nhanh lấy đủ cả năm góc trong khoảng hai chục giây — với họ, dừng
# ngay khi vừa đủ bốn góc là vứt đi một góc mà lẽ ra lấy được không tốn gì.
# Người loay hoay thì thường kẹt mãi ở đúng một góc (hay gặp nhất là "cúi xuống"),
# và bắt họ chờ tới hết hạn 75 giây rồi báo hỏng là cách chắc chắn khiến không ai
# muốn dùng nữa.
#
# Nên: đủ cả năm thì dừng ngay, còn đủ bốn thì chờ tới mốc mềm này rồi dừng. Tối
# đa 20 giây thay vì 75, mà vẫn lấy được góc thứ năm mỗi khi nó tới kịp.
# Rút 30 -> 20 giây ngày 29/9/2026, cùng mốc với hộp thoại quay ở trang Nhân sự.
CAPTURE_SOFT_SECONDS = float(os.environ.get("ENROLL_T_CAPTURE_SOFT", "20"))

# Khuôn mặt phải chiếm bao nhiêu phần bề rộng khung hình thì coi là đủ gần.
FACE_MIN_RATIO = float(os.environ.get("ENROLL_FACE_MIN_RATIO", "0.12"))
FACE_MAX_RATIO = float(os.environ.get("ENROLL_FACE_MAX_RATIO", "0.55"))
# Lệch khỏi tâm khung hình bao nhiêu thì phải nhắc dịch vào giữa.
CENTER_TOLERANCE = float(os.environ.get("ENROLL_CENTER_TOL", "0.22"))
# Giãn cách giữa hai lần nhắc cùng một nội dung, tránh đọc dồn dập.
NAG_SECONDS = float(os.environ.get("ENROLL_NAG_SECONDS", "6"))


def _ly_do_khong_phai_camera_chinh(camera_code):
    """Chặn mở phiên ở camera không phải camera chính.

    VÌ SAO PHẢI CHẶN
    Vòng quay hình chỉ đổ khung vào phiên ghi danh khi camera đó là camera chính
    (`observe_enroll=worker.is_main` trong storage/main.py). Phiên mở ở camera khác
    vẫn báo "armed" rồi nằm im tới hết giờ, không một lời giải thích — người dùng
    đứng trước camera vẫy tay mãi mà máy không phản ứng, và không có gì trong nhật
    ký chỉ ra vì sao. Thà từ chối ngay với câu nói rõ.

    Giới hạn này biến mất khi camera IP có loa và micro riêng; lúc đó vòng quay lọc
    theo mã camera của phiên thay vì theo cờ camera chính.

    Trả về None nếu hợp lệ, hoặc câu giải thích nếu không.
    """
    try:
        from modules.storage import main as storage
    except Exception:
        return None          # chạy ngoài máy chủ (kiểm thử) thì không chặn

    try:
        worker = storage.main_worker()
    except Exception:
        return None
    # CHỈ chặn khi biết CHẮC là sai camera. Không có worker nào (máy chủ vừa khởi
    # động, hay đang chạy kiểm thử) thì để đi tiếp: chặn nhầm còn khó hiểu hơn là
    # để phiên hết giờ.
    if worker is None:
        return None

    dang_chinh = str(getattr(worker, "camera_code", "") or "").upper()
    xin = str(camera_code or "").upper()
    if dang_chinh and xin and dang_chinh != xin:
        return (f"Chỉ camera chính mới chạy được luồng thêm người mới. "
                f"Hiện camera chính là {dang_chinh}, không phải {xin}. "
                f"Hãy đổi camera chính sang {xin} ở trang Quản lý camera, "
                f"hoặc mở phiên ở {dang_chinh}.")
    return None


# Tự sẵn sàng khi thấy mặt quản trị viên, không cần bấm nút trên web.
AUTO_ARM = os.environ.get("ENROLL_AUTO_ARM", "true").lower() != "false"

# Thấy mặt admin xong thì coi là "admin còn đứng đó" trong bao nhiêu giây.
#
# Đây chính là chỗ ràng buộc "phải thấy CẢ admin LẪN bàn tay xòe": cử chỉ chỉ được
# tính khi mặt admin vừa xuất hiện trong khoảng thời gian này. Để rộng thì admin đi
# khỏi rồi người khác giơ tay vẫn mở được phiên; để hẹp quá thì chính admin giơ tay
# lên che mất mặt mình là hệ thống không nhận.
ADMIN_PRESENT_WINDOW = float(os.environ.get("ENROLL_ADMIN_WINDOW", "2.5"))

# Vừa xong (hoặc vừa huỷ) một phiên thì nghỉ chừng này giây rồi mới nhận cử chỉ
# tiếp. Không có nó thì bàn tay vẫn đang giơ từ phiên trước lập tức mở phiên mới.
AUTO_ARM_COOLDOWN = float(os.environ.get("ENROLL_AUTO_COOLDOWN", "12"))


def is_admin(name):
    return bool(name) and str(name).strip().lower() in ADMIN_NAMES


class EnrollSession:
    def __init__(self):
        self._lock = threading.RLock()
        self.reset()

    # ------------------------------------------------------------------ trạng thái
    def reset(self):
        with self._lock:
            self.state = IDLE
            self.session_id = None
            self.admin_name = None
            self.camera_code = None
            self.connection_string = None
            self.audio = None
            self.started_at = 0.0
            self.entered_at = 0.0
            self.coverage = pose.PoseCoverage()
            self.identity = {}
            self.person_id = None
            self.capture_result = None
            self.error = None
            self.log = []
            self._last_nag = {}
            self._recording = False
            self._admin_seen_at = 0.0
            self._admin_ten_cuoi = None
            # Nghỉ một lúc trước khi nhận cử chỉ tiếp.
            #
            # Thiếu nó thì bàn tay VẪN ĐANG GIƠ từ phiên vừa kết thúc lập tức mở
            # phiên mới — người dùng chưa kịp hạ tay đã nghe đọc lại ba yêu cầu từ
            # đầu. Đặt trong reset() để mọi lối kết thúc (xong, huỷ, hết giờ) đều
            # đi qua đây.
            #
            # PHẢI đặt ở CUỐI hàm. Đặt ở đầu thì chính dòng gán mặc định bên dưới
            # xoá mất nó ngay trong cùng một lần gọi — bài kiểm thử
            # test_vua_xong_phien_thi_nghi_da_khong_mo_lai_ngay bắt được đúng lỗi này.
            self._khoa_tu_dong_den = time.monotonic() + AUTO_ARM_COOLDOWN
            gesture.disarm()

    def _note(self, message):
        self.log.append({"at": time.time(), "state": self.state, "message": message})
        del self.log[:-60]
        # Nhật ký trên đĩa: bản trong RAM ở trên chỉ phục vụ màn hình đang mở, mất
        # ngay khi khởi động lại — mà đó đúng là lúc người ta đi tìm nguyên nhân.
        if self.session_id:
            try:
                history.add_step(self.session_id, self.state, message)
            except Exception:
                pass

    def _go(self, state):
        self.state = state
        self.entered_at = time.monotonic()
        self._last_nag.clear()
        self._note(f"→ {state}")
        # Cử chỉ chỉ bật ở đúng những bước cần chờ tay. Đây là điều kiện khởi động
        # mô hình — ngoài các bước này, MediaPipe không chạy một phép tính nào.
        if state in (ARMED, CONFIRM, APPROVE):
            gesture.arm()
        else:
            gesture.disarm()

    def _say(self, text, key=None, wait=False):
        """Đọc một câu. key khác None thì áp dụng giãn cách để khỏi lải nhải."""
        if key is not None:
            now = time.monotonic()
            if now - self._last_nag.get(key, -999) < NAG_SECONDS:
                return
            self._last_nag[key] = now
        voice.say(text, wait=wait)

    # ------------------------------------------------------------------ vào/ra
    def arm(self, camera_code, connection_string, admin_name=None):
        """Admin đã được nhận ra ở camera này; chờ cử chỉ bắt đầu."""
        with self._lock:
            if self.state not in (IDLE, ARMED):
                return {"status": "busy", "state": self.state}

            khong_phai_chinh = _ly_do_khong_phai_camera_chinh(camera_code)
            if khong_phai_chinh:
                return {"status": "not_main", "detail": khong_phai_chinh}

            audio = devices.audio_for(camera_code, connection_string)
            problem = devices.missing_hardware(audio)
            if problem:
                # Không đọc được ra loa thì báo bằng dữ liệu trả về; giao diện web
                # hiện lên. Vẫn KHÔNG chặn cứng theo mã camera — chỉ cần khai báo
                # ENROLL_AUDIO_MAP khi lắp loa là chỗ này tự thông.
                return {"status": "no_audio", "detail": problem, "audio": audio.as_dict()}

            self.camera_code = camera_code
            self.connection_string = connection_string
            self.audio = audio
            self.started_at = time.time()
            self.admin_name = admin_name
            self.session_id = history.new_id()
            try:
                history.start(self.session_id, camera_code, admin_name)
            except Exception as e:
                print(f"⚠️ Không ghi được nhật ký phiên: {e}")
            self._go(ARMED)
            # KHÔNG nói gì ở bước này — cố ý.
            #
            # Nhận ra quản trị viên là chuyện xảy ra suốt ngày: chỉ cần đi ngang
            # camera là hệ thống thấy mặt. Nếu mỗi lần thấy lại cất tiếng hỏi "có
            # thêm người mới không" thì cả phòng phải nghe một câu vô nghĩa hàng
            # chục lần mỗi ngày, và người ta sẽ tắt loa — mất luôn cả phần chào hỏi.
            #
            # Ý định phải do CON NGƯỜI phát ra, không phải do hệ thống đoán. Vì vậy
            # bước ARMED im lặng, chỉ theo dõi. Giơ bàn tay mở (5 ngón) mới là tín
            # hiệu "tôi muốn thêm người mới", và lúc đó hệ thống mới lên tiếng ở
            # bước BRIEFING.
            return self.status()

    def cancel(self, reason=None):
        with self._lock:
            if self.state == IDLE:
                return self.status()
            voice.drain()
            if self._recording:
                self._safe_stop_recording(save=False)
            self._say(reason or prompts.CANCELLED)
            self._note(f"huỷ: {reason or 'người dùng huỷ'}")
            state_before = self.state
            if self.session_id:
                try:
                    history.finish(
                        self.session_id,
                        "cancelled",
                        error=reason,
                        angles=sorted(self.coverage.done),
                    )
                except Exception:
                    pass
            self.reset()
            self.state = IDLE
            return {"status": "cancelled", "from": state_before}

    # ------------------------------------------------------------------ tín hiệu
    def answer(self, value):
        """Trả lời có/không cho bước đang chờ. value: True | False."""
        with self._lock:
            if self.state == CONFIRM:
                if value:
                    self._say(prompts.CONFIRM_OK)
                    self._go(APPROVE)
                    self._say(prompts.APPROVE_ASK)
                else:
                    self._say(prompts.CONFIRM_RETRY)
                    self.identity = {}
                    self._go(IDENTITY)
                    self._say(prompts.IDENTITY_CHOICE)
                return self.status()

            if self.state == APPROVE:
                if not value:
                    return self.cancel(prompts.APPROVE_DENIED)
                # Duyệt thì phải thấy mặt admin NGAY LÚC NÀY.
                if time.monotonic() - self._admin_seen_at > 3.0:
                    self._say(prompts.APPROVE_NEED_ADMIN, key="need_admin")
                    # Thứ tự trải KHÔNG được đảo: status() cũng trả về khoá
                    # "status", nên nếu viết {"status": ..., **self.status()} thì
                    # giá trị "ok" của nó ghi đè lên "need_admin" và bên gọi tưởng
                    # đã duyệt xong — tức chốt chặn quản trị viên mất tác dụng
                    # trong im lặng.
                    return {**self.status(), "status": "need_admin"}
                self._start_training()
                return self.status()

            return {"status": "ignored", "state": self.state}

    def supply_identity(self, full_name, birth_date, source="manual"):
        """Nhận tên và ngày sinh.

        Giai đoạn A-B: admin nhập từ giao diện web.
        Giai đoạn C-D: cùng hàm này, nguồn là giọng nói hoặc căn cước — máy trạng
        thái không cần biết khác biệt.
        """
        with self._lock:
            if self.state != IDENTITY:
                return {"status": "ignored", "state": self.state}
            if not full_name or not birth_date:
                return {"status": "error", "detail": "Thiếu tên hoặc ngày sinh."}
            self.identity = {
                "full_name": str(full_name).strip(),
                "birth_date": str(birth_date).strip(),
                "source": source,
            }
            self._go(CONFIRM)
            # Đọc lại đúng thứ vừa nghe/nhận được. Người nghe xác nhận cái HỆ THỐNG
            # hiểu, không phải cái họ tưởng mình đã nói.
            self._say(
                prompts.CONFIRM_READBACK.format(
                    name=self.identity["full_name"], dob=self.identity["birth_date"]
                )
            )
            return self.status()

    # ------------------------------------------------------------------ mỗi khung hình
    def observe(self, frame, detections, tracks):
        """Gọi từ vòng lặp khung hình. detections: [(box, landmarks, score)]."""
        with self._lock:
            # Ghi nhận admin có đang trong khung hình không. LÀM TRƯỚC MỌI THỨ,
            # kể cả khi đang nhàn rỗi — chính lúc nhàn rỗi mới cần biết admin tới.
            for t in tracks or []:
                ten = getattr(t, "name", None)
                if is_admin(ten):
                    self._admin_seen_at = time.monotonic()
                    self._admin_ten_cuoi = ten
                    break
            admin_co_mat = time.monotonic() - self._admin_seen_at < ADMIN_PRESENT_WINDOW

            if self.state == IDLE:
                self._canh_khi_nhan_roi(frame, admin_co_mat)
                return
            self._check_timeout()
            if self.state == IDLE:
                return

            g = gesture.feed(frame) if gesture.is_armed() else None

            if self.state == ARMED:
                self._on_armed(g)
            elif self.state == STAGING:
                self._on_staging(frame, detections)
            elif self.state == CAPTURE:
                self._on_capture(frame, detections)
            elif self.state in (CONFIRM, APPROVE):
                if g == gesture.THUMBS_UP:
                    self.answer(True)
                elif g == gesture.FIST:
                    self.answer(False)

    def _canh_khi_nhan_roi(self, frame, admin_co_mat):
        """Đang nhàn rỗi: chờ ĐỒNG THỜI mặt quản trị viên và bàn tay xòe.

        VÌ SAO BỎ NÚT "MỞ PHIÊN"
        Bấm nút trên web rồi mới ra trước camera giơ tay là hai việc ở hai chỗ khác
        nhau — người dùng phải chạy qua chạy lại. Ý định thể hiện bằng chính bàn tay
        thì tự nhiên hơn, và vẫn là ý định do CON NGƯỜI phát ra chứ không phải hệ
        thống đoán.

        VÌ SAO KHÔNG TỐN CPU THÊM MẤY
        Bộ nhận cử chỉ CHỈ chạy khi mặt admin vừa xuất hiện. Không có admin trong
        khung thì không một phép tính nào của MediaPipe được thực hiện, và mô hình
        tự nhả sau ENROLL_GESTURE_IDLE giây. Camera giám sát cả ngày không thấy admin
        thì chi phí đúng bằng không.

        VÌ SAO KHÔNG GHI NHẬT KÝ PHIÊN Ở ĐÂY
        Trạng thái này không tạo phiên. Nếu cứ thấy admin là mở một phiên rồi để nó
        hết giờ thì mỗi lần admin đi ngang camera lại sinh một dòng "đã huỷ" — nhật
        ký đầy rác và không còn đọc được. Phiên chỉ sinh ra khi bàn tay thật sự xuất
        hiện, tức khi có ý định thật.

        GIỚI HẠN CẦN BIẾT: hệ thống đòi mặt admin và bàn tay xòe cùng có mặt trong
        khoảng ADMIN_PRESENT_WINDOW giây, chứ KHÔNG chứng minh được bàn tay đó là
        tay của chính admin. Muốn chặt hơn thì phải gắn bàn tay với từng người, việc
        đó nặng hơn nhiều và chưa làm.
        """
        if not AUTO_ARM:
            return
        if not admin_co_mat:
            # Không nhả tay ở đây: gesture tự nhả sau khi nhàn rỗi đủ lâu, nên admin
            # quay mặt đi một nhịp rồi quay lại không phải nạp lại mô hình.
            return
        if time.monotonic() < self._khoa_tu_dong_den:
            return

        gesture.arm()
        if gesture.feed(frame) == gesture.OPEN_PALM:
            self._bat_dau_tu_dong()

    def _bat_dau_tu_dong(self):
        """Đủ điều kiện: mở phiên rồi vào thẳng bước đọc yêu cầu."""
        try:
            from modules.storage import main as storage
            worker = storage.main_worker()
        except Exception as e:
            print(f"⚠️ Không lấy được camera chính để mở phiên: {e}")
            return
        if worker is None:
            return

        camera_code = getattr(worker, "camera_code", None)
        connection_string = getattr(worker, "connection_string", None)
        audio = devices.audio_for(camera_code, connection_string)
        if devices.missing_hardware(audio):
            # Không có loa thì cả luồng vô nghĩa; im lặng bỏ qua chứ đừng mở phiên
            # rồi kẹt ở bước đọc yêu cầu.
            self._khoa_tu_dong_den = time.monotonic() + AUTO_ARM_COOLDOWN
            return

        self.camera_code = camera_code
        self.connection_string = connection_string
        self.audio = audio
        self.started_at = time.time()
        self.admin_name = self._admin_ten_cuoi
        self.session_id = history.new_id()
        try:
            history.start(self.session_id, camera_code, self.admin_name)
        except Exception as e:
            print(f"⚠️ Không ghi được nhật ký phiên: {e}")

        self._go(BRIEFING)
        self._note("admin ra hiệu bắt đầu (tự động)")
        threading.Thread(target=self._read_briefing, daemon=True).start()

    def _on_armed(self, g):
        if g == gesture.OPEN_PALM:
            self._go(BRIEFING)
            self._note("admin ra hiệu bắt đầu")
            # Đọc yêu cầu xong mới sang bước căn vị trí: người mới cần nghe hết
            # rồi mới bước vào, chứ không phải vừa nghe vừa bị chỉnh chỗ đứng.
            threading.Thread(target=self._read_briefing, daemon=True).start()
        elif g == gesture.FIST:
            self.cancel()

    def _read_briefing(self):
        voice.say(prompts.BRIEFING, wait=True, timeout=60)
        with self._lock:
            if self.state == BRIEFING:
                self._go(STAGING)

    def _on_staging(self, frame, detections):
        h, w = frame.shape[:2]
        faces = detections or []

        if not faces:
            self._say(prompts.STAGING_WAIT, key="wait")
            return
        if len(faces) > 1:
            # Luật "chỉ một người" chỉ có hiệu lực từ đây tới hết bước quay — đây
            # cũng là lý do admin được yêu cầu bước ra trước đó.
            self._say(prompts.STAGING_CROWDED.format(count=len(faces)), key="crowd")
            return

        (x1, y1, x2, y2), _lm, _sc = faces[0]
        ratio = (x2 - x1) / float(w)
        cx = ((x1 + x2) / 2.0) / float(w)
        cy = ((y1 + y2) / 2.0) / float(h)

        if ratio < FACE_MIN_RATIO:
            self._say(prompts.STAGING_TOO_FAR, key="far")
            return
        if ratio > FACE_MAX_RATIO:
            self._say(prompts.STAGING_TOO_CLOSE, key="close")
            return
        if abs(cx - 0.5) > CENTER_TOLERANCE or abs(cy - 0.5) > CENTER_TOLERANCE:
            self._say(prompts.STAGING_OFF_CENTER, key="center")
            return

        self._say(prompts.STAGING_READY)
        self._begin_capture()

    def _begin_capture(self):
        from modules.storage import face_capture

        self.coverage.reset()
        try:
            # person_id chưa có ở đây — tên còn chưa hỏi. Gắn hồ sơ ở bước dừng quay.
            result = face_capture.start_session(None, self.connection_string)
        except Exception as e:
            self.error = str(e)
            self.cancel(prompts.TRAIN_FAIL.format(reason=str(e)))
            return
        if isinstance(result, dict) and result.get("status") == "error":
            self.error = result.get("detail")
            self.cancel(prompts.TRAIN_FAIL.format(reason=result.get("detail", "")))
            return

        self._recording = True
        self._go(CAPTURE)
        self._say(prompts.CAPTURE_START)

    def _on_capture(self, frame, detections):
        faces = detections or []
        if not faces:
            self._say(prompts.CAPTURE_LOST, key="lost")
            return
        if len(faces) > 1:
            self._say(prompts.CAPTURE_CROWDED, key="crowd2")
            return

        box, landmarks, _sc = faces[0]
        got = self.coverage.update(landmarks, box)
        if got:
            self._say(prompts.CAPTURE_GOT)
            self._note(f"đủ góc {got}")

        if self.coverage.complete:
            self._say(prompts.CAPTURE_OK)
            self._finish_capture()
            return

        # Đủ số góc tối thiểu và đã qua mốc mềm: lưu luôn, không bắt chờ hết hạn.
        if self.coverage.enough and time.monotonic() - self.entered_at >= CAPTURE_SOFT_SECONDS:
            self._say(prompts.CAPTURE_ENOUGH.format(count=len(self.coverage.done)))
            self._finish_capture()
            return

        missing = self.coverage.missing
        if missing:
            self._say(
                prompts.CAPTURE_ASK.format(direction=pose.DIRECTION_VI[missing[0]]),
                key=f"ask_{missing[0]}",
            )

    def _finish_capture(self):
        # Dừng máy quay nhưng CHƯA tách mặt: phải có hồ sơ người thì ảnh mới biết
        # gắn vào đâu. Tệp video giữ nguyên tới lúc đó.
        self._go(IDENTITY)
        self._say(prompts.IDENTITY_CHOICE)

    # ------------------------------------------------------------------ huấn luyện
    def _start_training(self):
        self._go(TRAINING)
        self._say(prompts.TRAIN_START)
        threading.Thread(target=self._train_worker, daemon=True).start()

    def _train_worker(self):
        from modules.storage import face_capture, face_training

        try:
            person = self._create_person()
            if not person:
                raise RuntimeError("Không tạo được hồ sơ nhân sự.")
            self.person_id = person

            result = face_capture.stop_session(save=True, person_id=person)
            self._recording = False
            self.capture_result = result
            if result.get("status") != "ok":
                raise RuntimeError(result.get("detail", "Không tách được khuôn mặt."))

            face_training.enroll_person(person_id=person, full_name=self.identity.get("full_name"))
        except Exception as e:
            with self._lock:
                self.error = str(e)
                self._say(prompts.TRAIN_FAIL.format(reason=str(e)))
                self._note(f"huấn luyện lỗi: {e}")
                if self.session_id:
                    try:
                        history.finish(
                            self.session_id,
                            "failed",
                            error=str(e),
                            person_id=self.person_id,
                            full_name=self.identity.get("full_name"),
                            birth_date=self.identity.get("birth_date"),
                            angles=sorted(self.coverage.done),
                        )
                    except Exception:
                        pass
                self.reset()
            return

        self._mark_trained(person)

        with self._lock:
            self._go(VERIFY)
            self._say(prompts.TRAIN_DONE)
            self._say(prompts.VERIFY_OK)
            self._go(DONE)
            self._note("hoàn tất")
            if self.session_id:
                try:
                    history.finish(
                        self.session_id,
                        "done",
                        person_id=person,
                        full_name=self.identity.get("full_name"),
                        birth_date=self.identity.get("birth_date"),
                        identity_source=self.identity.get("source"),
                        angles=sorted(self.coverage.done),
                        faces=(self.capture_result or {}).get("faces"),
                    )
                except Exception:
                    pass

    def _create_person(self):
        """Tạo hồ sơ nhân sự với đúng hai thông tin đã hỏi.

        Backend đang bắt buộc bảy trường khi tạo người. Luồng này chỉ hỏi tên và
        ngày sinh, nên phần còn lại điền giá trị chỗ trống để admin bổ sung sau từ
        trang Nhân sự. Nếu về sau mở một đường tạo hồ sơ rút gọn ở backend thì thay
        chỗ này, phần còn lại của máy trạng thái không đổi.
        """
        import requests

        base = os.getenv("NEXT_PUBLIC_API_BASE_URL") or "http://127.0.0.1:8081/api"
        payload = {
            "full_name": self.identity["full_name"],
            "birth_date": self.identity["birth_date"],
            "gender": self.identity.get("gender") or "Other",
            "email": self.identity.get("email") or "",
            "phone_number": self.identity.get("phone_number") or "",
            "address": self.identity.get("address") or "",
            "position_id": self.identity.get("position_id") or "",
            # Ba dấu để trang quản trị lần ra được hồ sơ nào do máy tạo:
            #   enroll_source     phân biệt với hồ sơ nhập tay
            #   needs_review      luồng này chỉ hỏi tên và ngày sinh, phần còn lại
            #                     trống nên phải có người bổ sung
            #   enroll_session_id lần ngược về đúng phiên trong nhật ký khi có sự cố
            "enroll_source": "auto",
            "needs_review": True,
            "enroll_session_id": self.session_id or "",
        }
        r = requests.post(f"{base}/people", json=payload, timeout=20)
        if r.status_code >= 400:
            raise RuntimeError(f"Backend từ chối tạo hồ sơ ({r.status_code}): {r.text[:200]}")
        data = r.json().get("data") or {}
        return data.get("_id")

    def _mark_trained(self, person_id):
        """Đặt face_status = trained cho hồ sơ vừa huấn luyện.

        Trang Duyệt model AI đọc đúng trường này. Không cập nhật thì người vừa
        được huấn luyện xong vẫn hiện là "chưa có dữ liệu" ở đó, và người duyệt
        không phân biệt được với hồ sơ thật sự chưa làm gì.
        """
        import requests

        base = os.getenv("NEXT_PUBLIC_API_BASE_URL") or "http://127.0.0.1:8081/api"
        try:
            body = {"face_status": "trained", "face_trained_at": time.strftime("%Y-%m-%dT%H:%M:%S")}
            video = (self.capture_result or {}).get("video_url")
            if video:
                body["face_video_url"] = video
            requests.put(f"{base}/people/{person_id}", json=body, timeout=15)
        except Exception as e:
            print(f"⚠️ Không cập nhật được trạng thái duyệt: {e}")

    def _safe_stop_recording(self, save=False):
        from modules.storage import face_capture

        try:
            face_capture.stop_session(save=save)
        except Exception:
            pass
        self._recording = False

    # ------------------------------------------------------------------ hạn giờ
    def _check_timeout(self):
        limit = TIMEOUTS.get(self.state)
        if not limit:
            return
        if time.monotonic() - self.entered_at <= limit:
            return
        if self.state == CAPTURE:
            # Hết hạn mà vẫn đủ số góc tối thiểu thì nhận, không bắt quay lại từ
            # đầu: bắt làm lại chỉ đổi được một góc mặt lấy toàn bộ công sức của
            # người đứng trước camera.
            if self.coverage.enough:
                self._say(prompts.CAPTURE_ENOUGH.format(count=len(self.coverage.done)))
                self._finish_capture()
                return
            self._say(prompts.CAPTURE_FAIL)
            self._safe_stop_recording(save=False)
            self.coverage.reset()
            self._go(STAGING)
            return
        self.cancel(prompts.TIMEOUT)

    # ------------------------------------------------------------------ báo cáo
    def status(self):
        with self._lock:
            remain = None
            limit = TIMEOUTS.get(self.state)
            if limit:
                remain = max(0.0, limit - (time.monotonic() - self.entered_at))
            return {
                "status": "ok",
                "state": self.state,
                "session_id": self.session_id,
                "admin_name": self.admin_name,
                "camera_code": self.camera_code,
                "audio": self.audio.as_dict() if self.audio else None,
                "seconds_left": None if remain is None else round(remain, 1),
                "coverage": {
                    "done": sorted(self.coverage.done),
                    "missing": self.coverage.missing,
                    "current": self.coverage.current,
                },
                "identity": self.identity,
                "person_id": self.person_id,
                "admin_in_frame": time.monotonic() - self._admin_seen_at < 3.0,
                "gesture": gesture.stats(),
                "error": self.error,
                "log": self.log[-12:],
            }


_session = EnrollSession()


def get_session():
    return _session


def observe(frame, detections, tracks):
    """Móc vào vòng lặp khung hình. Trả về ngay khi không có phiên nào đang chạy."""
    if _session.state == IDLE:
        return
    try:
        _session.observe(frame, detections, tracks)
    except Exception as e:
        print(f"⚠️ Lỗi trong phiên ghi danh: {e}")
