"""Luồng nền giữ sổ người lạ gọn và khớp với CSDL.

Cứ GIAY_GOM giây một lần:
  1. `stranger_registry.gom_dinh_ky()` gộp các nhãn hoá ra là cùng một người, và
     chuyển nhãn sang người quen nếu họ vừa được ghi danh;
  2. ghi sổ xuống đĩa (state/nguoi_la.npz) — khởi động lại máy AI không mất nhãn;
  3. báo các thay đổi cho backend để đổi nhãn trên những bản ghi ĐÃ lưu
     (POST /person-appearances/strangers/sync). Backend chưa lên thì giữ lại, lần
     sau gửi tiếp — hàng chờ cũng nằm trong tệp sổ.

Đây là bước làm cho "vài bản ghi đầu tách rời, sau đó gom về một" thành hiện thực:
lúc mới gặp, hai lượt của cùng một người có thể nhận hai nhãn (góc mặt khác hẳn
nhau); khi tâm của hai nhãn đã đủ mẫu để thấy là một, lần gom kế tiếp nhập lại và
lịch sử cũ đổi theo.
"""
import os
import threading

import requests

from ..multi_task import face_identity, stranger_registry

GIAY_GOM = float(os.environ.get("STRANGER_CONSOLIDATE_SECONDS", "300"))

_dung = threading.Event()
_luong = None


def chay_mot_lan(base_url=None):
    """Gom + ghi + đồng bộ. Trả về (số thay đổi mới, số đã đồng bộ)."""
    base_url = base_url or os.getenv("NEXT_PUBLIC_API_BASE_URL")
    try:
        kho = face_identity.get_store()
    except Exception as e:
        print(f"⚠️ Gom người lạ: không đọc được kho khuôn mặt ({e}) — chỉ gộp, không chuyển")
        kho = None

    moi = stranger_registry.gom_dinh_ky(kho)
    for d in moi:
        dau = "🔗" if d["kind"] == "merge" else "🪪"
        print(f"{dau} Người lạ: {d['from']} → {d['to']}")

    da_gui = 0
    cho = stranger_registry.lay_cho_dong_bo()
    if cho and base_url:
        try:
            r = requests.post(f"{base_url}/person-appearances/strangers/sync",
                              json={"changes": cho}, timeout=30)
            if 200 <= r.status_code < 300:
                stranger_registry.da_dong_bo(len(cho))
                da_gui = len(cho)
            else:
                print(f"⚠️ Đồng bộ người lạ: HTTP {r.status_code} {r.text[:200]}")
        except Exception as e:
            print(f"⚠️ Đồng bộ người lạ: {e} — sẽ thử lại lần sau")

    try:
        stranger_registry.luu()
    except Exception as e:
        print(f"⚠️ Không ghi được sổ người lạ: {e}")
    return len(moi), da_gui


def _vong():
    while not _dung.wait(GIAY_GOM):
        try:
            chay_mot_lan()
        except Exception as e:
            print(f"⚠️ Gom người lạ lỗi: {e}")


def bat_dau():
    global _luong
    if _luong is not None and _luong.is_alive():
        return
    _dung.clear()
    _luong = threading.Thread(target=_vong, name="stranger-sync", daemon=True)
    _luong.start()


def dung():
    """Lúc tắt máy chủ: dừng vòng lặp và ghi sổ lần cuối."""
    _dung.set()
    try:
        stranger_registry.luu()
    except Exception as e:
        print(f"⚠️ Không ghi được sổ người lạ: {e}")
