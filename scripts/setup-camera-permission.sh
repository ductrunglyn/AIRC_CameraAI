#!/bin/bash
# Cấp quyền Camera VĨNH VIỄN cho máy chủ AI. Chỉ cần chạy MỘT LẦN trên mỗi máy.
#
# Chạy tệp xin quyền dưới launchd chứ không chạy thẳng ở đây, vì macOS ghi quyền
# cho tiến trình chịu trách nhiệm: chạy thẳng trong Terminal thì quyền ghi cho
# Terminal, mà lúc máy tự khởi động lại thì không có Terminal nào. Dưới launchd,
# chính chương trình python chịu trách nhiệm và giữ quyền cho riêng nó.
#
# Dùng:  ./scripts/setup-camera-permission.sh

set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PY="${PY_ENV:-$HOME/anaconda3/envs/AIRC_Camera}/bin/python"
LABEL="sc.camera-permission"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$ROOT/.tunnel/camera-permission.log"

[ -x "$PY" ] || { echo "Không thấy Python tại $PY"; exit 1; }
mkdir -p "$ROOT/.tunnel"
: > "$LOG"

"$PY" -c "import AVFoundation" 2>/dev/null || {
    echo "Đang cài thư viện pyobjc (chỉ lần đầu)..."
    "$PY" -m pip install -q pyobjc-framework-AVFoundation || exit 1
}

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>$PY</string>
        <string>$ROOT/scripts/grant_camera_access.py</string>
    </array>
    <key>WorkingDirectory</key><string>$ROOT</string>
    <key>EnvironmentVariables</key>
    <dict><key>PYTHONUNBUFFERED</key><string>1</string></dict>
    <key>StandardOutPath</key><string>$LOG</string>
    <key>StandardErrorPath</key><string>$LOG</string>
    <key>RunAtLoad</key><false/>
</dict>
</plist>
PLIST

echo "Đang chạy — HÃY NHÌN MÀN HÌNH, bấm 'Cho phép' khi macOS hỏi quyền Camera."
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null
launchctl bootstrap "gui/$(id -u)" "$PLIST" || exit 1
launchctl kickstart -k "gui/$(id -u)/$LABEL" || exit 1

for _ in $(seq 1 60); do
    grep -q "Đã được cấp quyền\|Chưa được cấp quyền\|bị từ chối\|Thiếu thư viện" "$LOG" 2>/dev/null && break
    sleep 3
done
sleep 6
echo "----------------------------------------"
cat "$LOG"
echo "----------------------------------------"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null
rm -f "$PLIST"
