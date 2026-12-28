"""Nhật ký các phiên ghi danh không chạm.

VÌ SAO GHI RA TỆP CHỨ KHÔNG GIỮ TRONG BỘ NHỚ
Phiên ghi danh tạo ra hồ sơ nhân sự thật và đưa khuôn mặt thật vào model. Khi có
sai sót — nhầm tên, nhầm người, huấn luyện hụt — thứ đầu tiên cần là câu trả lời
cho "lúc nào, ở camera nào, ai duyệt, kết cục ra sao". Giữ trong RAM thì mỗi lần
khởi động lại máy chủ là mất sạch, mà khởi động lại chính là việc hay xảy ra ngay
sau khi có sự cố.

Mỗi dòng một bản ghi JSON: nối thêm rẻ, đọc được bằng mắt, và hỏng một dòng không
kéo theo cả tệp như khi ghi một mảng JSON lớn.
"""
import json
import os
import threading
import time
import uuid

LOG_PATH = os.environ.get(
    "ENROLL_HISTORY_PATH",
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".tunnel", "enroll-history.jsonl"),
)
MAX_RECORDS = int(os.environ.get("ENROLL_HISTORY_MAX", "500"))

_lock = threading.Lock()


def new_id():
    return uuid.uuid4().hex[:12]


def _read_all():
    if not os.path.exists(LOG_PATH):
        return []
    out = []
    try:
        with open(LOG_PATH, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    out.append(json.loads(line))
                except Exception:
                    # Dòng hỏng thì bỏ qua đúng dòng đó, không làm mất cả nhật ký.
                    continue
    except Exception:
        return []
    return out


def _write_all(records):
    os.makedirs(os.path.dirname(LOG_PATH), exist_ok=True)
    tmp = LOG_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        for r in records[-MAX_RECORDS:]:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    os.replace(tmp, LOG_PATH)


def start(session_id, camera_code, admin_name):
    """Mở một bản ghi ngay khi phiên bắt đầu, chứ không đợi tới lúc kết thúc.

    Phiên hỏng giữa chừng — mất điện, treo, người bỏ đi — là phiên đáng xem nhất,
    mà nếu chỉ ghi lúc kết thúc thì đó lại đúng là những phiên không để lại dấu vết.
    """
    record = {
        "id": session_id,
        "camera_code": camera_code,
        "admin_name": admin_name,
        "started_at": time.time(),
        "ended_at": None,
        "outcome": "running",
        "person_id": None,
        "full_name": None,
        "birth_date": None,
        "identity_source": None,
        "angles": [],
        "faces": None,
        "error": None,
        "steps": [],
    }
    with _lock:
        records = _read_all()
        records.append(record)
        _write_all(records)
    return record


def update(session_id, **fields):
    with _lock:
        records = _read_all()
        for r in reversed(records):
            if r.get("id") == session_id:
                r.update(fields)
                _write_all(records)
                return r
    return None


def add_step(session_id, state, message):
    with _lock:
        records = _read_all()
        for r in reversed(records):
            if r.get("id") == session_id:
                steps = r.setdefault("steps", [])
                steps.append({"at": time.time(), "state": state, "message": message})
                del steps[:-40]
                _write_all(records)
                return r
    return None


def finish(session_id, outcome, **fields):
    return update(session_id, outcome=outcome, ended_at=time.time(), **fields)


def recent(limit=50):
    records = _read_all()
    records.sort(key=lambda r: r.get("started_at") or 0, reverse=True)
    return records[:limit]


def summary():
    """Số liệu tổng hợp cho đầu trang quản trị."""
    records = _read_all()
    counts = {}
    for r in records:
        counts[r.get("outcome", "unknown")] = counts.get(r.get("outcome", "unknown"), 0) + 1
    done = [r for r in records if r.get("outcome") == "done"]
    return {
        "total": len(records),
        "by_outcome": counts,
        "people_added": len([r for r in done if r.get("person_id")]),
        "last_started_at": max((r.get("started_at") or 0) for r in records) if records else None,
        "log_path": LOG_PATH,
    }
