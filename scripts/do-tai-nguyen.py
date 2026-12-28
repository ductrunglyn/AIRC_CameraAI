#!/usr/bin/env python3
"""Lấy mẫu CPU/RAM của từng dịch vụ trong lúc hệ thống chạy thật.

Vì sao không dùng `top` một phát: một ảnh chụp tức thời của tiến trình AI nói rất
ít — nó xử lý theo nhịp khung hình nên CPU nhảy giữa hai lần đọc. Lấy mẫu đều
trong một cửa sổ rồi báo trung vị + đỉnh mới ra được con số dùng để kết luận.

Dùng:  python scripts/do-tai-nguyen.py [số_giây]
"""

import subprocess
import sys
import time
from collections import defaultdict

GIAY = int(sys.argv[1]) if len(sys.argv) > 1 else 60
NHIP = 2.0

# Nhận diện tiến trình theo chuỗi trong dòng lệnh. Bám vào tên tệp chứ không bám
# vào PID: dịch vụ nào cũng có thể tự khởi động lại giữa chừng.
NHOM = {
    "AI (main.py)":      lambda c: "uvicorn" in c or ("python" in c and "main.py" in c),
    "Backend (node)":    lambda c: "node" in c and ("backend" in c or "ts-node" in c or "nodemon" in c),
    "Frontend (next)":   lambda c: "next-server" in c or ("node" in c and "/frontend" in c),
    "MongoDB":           lambda c: "mongod" in c,
    "Redis":             lambda c: "redis-server" in c,
    "cloudflared":       lambda c: "cloudflared" in c,
}


def chup():
    """Trả về {nhóm: (tổng %CPU, tổng RSS MB)} tại một thời điểm."""
    ra = subprocess.run(["ps", "-Ao", "pid,pcpu,rss,command"],
                        capture_output=True, text=True).stdout.splitlines()[1:]
    gom = defaultdict(lambda: [0.0, 0.0])
    for dong in ra:
        phan = dong.split(None, 3)
        if len(phan) < 4:
            continue
        _, cpu, rss, cmd = phan
        for ten, khop in NHOM.items():
            if khop(cmd):
                gom[ten][0] += float(cpu)
                gom[ten][1] += float(rss) / 1024.0
                break
    return gom


def trung_vi(xs):
    xs = sorted(xs)
    n = len(xs)
    return 0.0 if not n else (xs[n // 2] if n % 2 else (xs[n // 2 - 1] + xs[n // 2]) / 2)


def main():
    loi = int(subprocess.run(["sysctl", "-n", "hw.ncpu"], capture_output=True, text=True).stdout or 8)
    print(f"Lấy mẫu {GIAY}s, mỗi {NHIP}s — máy có {loi} lõi (100% = 1 lõi)\n")

    mau = defaultdict(lambda: ([], []))
    het = time.time() + GIAY
    while time.time() < het:
        for ten, (cpu, rss) in chup().items():
            mau[ten][0].append(cpu)
            mau[ten][1].append(rss)
        time.sleep(NHIP)

    print(f"{'Dịch vụ':<20} {'CPU trung vị':>13} {'CPU đỉnh':>10} {'RAM trung vị':>13} {'RAM đỉnh':>10}")
    print("-" * 72)
    tong_cpu = tong_ram = 0.0
    for ten in NHOM:
        if ten not in mau:
            continue
        cpus, rams = mau[ten]
        tv_cpu, tv_ram = trung_vi(cpus), trung_vi(rams)
        tong_cpu += tv_cpu
        tong_ram += tv_ram
        print(f"{ten:<20} {tv_cpu:>12.1f}% {max(cpus):>9.1f}% {tv_ram:>11.0f}MB {max(rams):>9.0f}MB")
    print("-" * 72)
    print(f"{'TỔNG':<20} {tong_cpu:>12.1f}% {'':>10} {tong_ram:>11.0f}MB")
    print(f"\nTức là chiếm khoảng {tong_cpu / loi:.1f}% toàn máy ({loi} lõi).")


if __name__ == "__main__":
    main()
