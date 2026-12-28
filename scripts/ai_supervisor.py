#!/usr/bin/env python
"""Vòng giám sát máy chủ AI, viết bằng Python để chạy được dưới launchd.

VÌ SAO KHÔNG DÙNG supervise.sh Ở ĐÂY
Dự án nằm trong thư mục Desktop, mà Desktop được macOS bảo vệ. Các chương trình
hệ thống của Apple như /bin/bash KHÔNG được cấp quyền đọc thư mục đó và cũng
không có cách nào cấp riêng, nên launchd gọi bash để chạy script trong dự án là
thất bại ngay:

    /bin/bash: .../scripts/_ai-runner.sh: Operation not permitted

Chương trình python trong môi trường AIRC_Camera thì đọc được — đã đo. Nên dưới
launchd, chính python đứng ra làm vòng giám sát, không qua bash. Chạy tay trong
Terminal thì vẫn dùng supervise.sh như cũ, hành vi hai bên giống nhau.

Dùng:  python scripts/ai_supervisor.py
"""
import os
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PY_BIN = os.path.dirname(sys.executable)
LOG = os.path.join(ROOT, ".tunnel", "ai.log")
RESTART_DELAY = 3


def log(line):
    """Ghi cả ra nhật ký dự án lẫn ra stdout của launchd.

    Ghi hai nơi vì nhật ký của launchd phải nằm ngoài Desktop (launchd tự nó
    không tạo được tệp trong đó), còn .tunnel/ai.log là chỗ mọi công cụ sẵn có
    đang đọc. Mất một trong hai là mất dấu vết lúc cần tìm.
    """
    stamped = f"{line}\n"
    sys.stdout.write(stamped)
    sys.stdout.flush()
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(stamped)
    except OSError:
        pass


def main():
    env = dict(os.environ)
    env["PATH"] = PY_BIN + os.pathsep + env.get("PATH", "")
    env.setdefault("PYTHONUNBUFFERED", "1")
    os.chdir(ROOT)

    while True:
        log(f"=== khoi dong {time.strftime('%F %T')} ===")
        try:
            proc = subprocess.Popen(
                [os.path.join(PY_BIN, "uvicorn"), "main:app", "--port", "1102"],
                cwd=ROOT, env=env,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, bufsize=1,
            )
        except OSError as e:
            log(f"!!! khong chay duoc uvicorn: {e}; thu lai sau {RESTART_DELAY}s")
            time.sleep(RESTART_DELAY)
            continue

        for line in proc.stdout:
            log(line.rstrip("\n"))
        code = proc.wait()
        log(f"!!! ai THOAT (ma {code}) luc {time.strftime('%F %T')}, khoi dong lai sau {RESTART_DELAY}s")
        time.sleep(RESTART_DELAY)


if __name__ == "__main__":
    main()
