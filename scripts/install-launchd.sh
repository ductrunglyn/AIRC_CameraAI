#!/bin/bash
# Cài các tác vụ nền chạy tự động, kể cả sau khi khởi động lại máy.
#
# Vì sao dùng launchd chứ không phải cron: launchd chạy ngay sau khi máy khởi động
# và tự chạy bù nếu máy đang ngủ vào giờ đã hẹn (cron thì bỏ qua luôn lượt đó).
# Trên máy để bàn hay bị ngủ, cron sẽ âm thầm không chạy sao lưu suốt nhiều ngày.
#
# Ba tác vụ được cài:
#   sc.monitor   giám sát sức khoẻ, chạy liên tục, tự bật lại nếu chết
#   sc.backup    sao lưu + kiểm tra khôi phục, 02:30 hằng ngày
#   sc.logrotate xoay vòng nhật ký, 03:00 hằng ngày
#
# KHÔNG cài các dịch vụ chính (backend/frontend/AI) vào launchd ở bước này — chúng
# đang chạy trong screen để còn xem trực tiếp được khi gỡ lỗi. Chuyển sang launchd
# là việc riêng, cần bàn.
#
# Dùng:  ./scripts/install-launchd.sh          cài và bật
#        ./scripts/install-launchd.sh --remove gỡ bỏ

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
AGENTS="$HOME/Library/LaunchAgents"
NODE_BIN="$(command -v node)"
mkdir -p "$AGENTS" "$ROOT/.tunnel"

LABELS=(sc.monitor sc.backup sc.logrotate)

if [ "${1:-}" = "--remove" ]; then
    for l in "${LABELS[@]}"; do
        launchctl unload "$AGENTS/$l.plist" 2>/dev/null || true
        rm -f "$AGENTS/$l.plist"
        echo "đã gỡ $l"
    done
    exit 0
fi

write_plist() {
    local label="$1"; shift
    local schedule="$1"; shift
    cat > "$AGENTS/$label.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>$label</string>
    <key>ProgramArguments</key>
    <array>
$(for a in "$@"; do echo "        <string>$a</string>"; done)
    </array>
    <key>WorkingDirectory</key><string>$ROOT</string>
    <key>StandardOutPath</key><string>$ROOT/.tunnel/$label.out.log</string>
    <key>StandardErrorPath</key><string>$ROOT/.tunnel/$label.err.log</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key><string>/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    </dict>
$schedule
</dict>
</plist>
PLIST
}

# Giám sát: chạy liên tục, launchd bật lại nếu tiến trình chết.
write_plist sc.monitor "    <key>KeepAlive</key><true/>
    <key>RunAtLoad</key><true/>" "$NODE_BIN" "$ROOT/scripts/monitor.js"

# Sao lưu: 02:30 hằng ngày.
write_plist sc.backup "    <key>StartCalendarInterval</key>
    <dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>30</integer></dict>" \
    /bin/bash "$ROOT/scripts/backup.sh"

# Xoay nhật ký: 03:00 hằng ngày.
write_plist sc.logrotate "    <key>StartCalendarInterval</key>
    <dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>0</integer></dict>" \
    /bin/bash "$ROOT/scripts/rotate-logs.sh"

for l in "${LABELS[@]}"; do
    launchctl unload "$AGENTS/$l.plist" 2>/dev/null || true
    launchctl load "$AGENTS/$l.plist"
    echo "đã cài và bật $l"
done

echo
echo "Kiểm tra:  launchctl list | grep sc\\."
echo "Nhật ký:   $ROOT/.tunnel/"
