#!/bin/bash
# Cho máy chủ AI chạy dưới launchd để KHÔNG BAO GIỜ phải xin quyền camera nữa.
#
# VẤN ĐỀ ĐANG GIẢI
# macOS ghi quyền camera cho "tiến trình chịu trách nhiệm" — thường là ứng dụng
# đứng đầu chuỗi khởi chạy. Trước đây máy chủ AI chạy trong `screen` mở từ
# Terminal.app, nên quyền là quyền CỦA TERMINAL. Hệ quả: mỗi lần khởi động lại
# máy, hoặc mỗi lần khởi động lại dịch vụ từ nơi khác, camera lại tắt tiếng với
#
#     OpenCV: not authorized to capture video (status 0), requesting...
#
# Dưới launchd thì không có ứng dụng nào đứng trên, chính chương trình python
# chịu trách nhiệm và giữ quyền của riêng nó — cấp một lần bằng
# ./scripts/setup-camera-permission.sh là xong vĩnh viễn, còn cả sau khi khởi
# động lại máy. Đã đo: mở được cả 3 camera dưới launchd với tiến trình cha là 1.
#
# VÌ SAO KHÔNG DÙNG SCREEN VÀ KHÔNG DÙNG BASH
# `screen -dmS` dưới launchd tạo được phiên nhưng KHÔNG chạy lệnh bên trong
# (thiếu terminal điều khiển) — đã thử, nhật ký rỗng.
# /bin/bash thì bị Desktop chặn: Apple không cấp quyền đọc thư mục được bảo vệ
# cho các chương trình hệ thống, nên bash không mở nổi script nằm trong dự án
# ("Operation not permitted"). Vì vậy launchd gọi thẳng python trong env — python
# đọc được Desktop — và python tự làm vòng giám sát trong scripts/ai_supervisor.py.
#
# VÌ SAO NHẬT KÝ CỦA LAUNCHD KHÔNG NẰM TRONG THƯ MỤC DỰ ÁN
# Dự án nằm trong Desktop, mà Desktop bị macOS bảo vệ. launchd không tự tạo được
# tệp nhật ký ở đó và bỏ cuộc với mã 78 (EX_CONFIG) — công việc chết ngay, không
# một dòng giải thích. Nhật ký của launchd để ở ~/Library/Logs/SmartCamera.
# Nhật ký chi tiết của dịch vụ vẫn nằm ở .tunnel/ai.log như cũ.
#
# Dùng:  ./scripts/install-ai-launchd.sh           cài và chạy ngay
#        ./scripts/install-ai-launchd.sh --remove  gỡ bỏ
#
# Sau khi cài:
#        launchctl kickstart -k gui/$(id -u)/sc.ai   khởi động lại từ BẤT KỲ đâu
#        launchctl print gui/$(id -u)/sc.ai          xem tình trạng

set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LABEL="sc.ai"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOGDIR="$HOME/Library/Logs/SmartCamera"
PY="${PY_ENV:-$HOME/anaconda3/envs/AIRC_Camera}/bin/python"
UID_="$(id -u)"

if [ "${1:-}" = "--remove" ]; then
    launchctl bootout "gui/$UID_/$LABEL" 2>/dev/null
    rm -f "$PLIST"
    echo "đã gỡ $LABEL"
    exit 0
fi

mkdir -p "$LOGDIR" "$HOME/Library/LaunchAgents"

# Dọn cách chạy cũ: screen tên Camera cùng supervisor và uvicorn mồ côi của nó.
# Bỏ qua bước này thì hai bản uvicorn tranh nhau cổng 1102, bản thua nằm im.
if screen -ls 2>/dev/null | grep -q "\.Camera"; then
    echo "Dừng screen Camera cũ..."
    screen -S Camera -X quit 2>/dev/null
    sleep 1
fi
pkill -f "supervise.sh ai" 2>/dev/null && echo "Đã dừng supervisor cũ."
pkill -f "uvicorn main:app" 2>/dev/null && echo "Đã dừng uvicorn cũ."
sleep 2

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>$PY</string>
        <string>$ROOT/scripts/ai_supervisor.py</string>
    </array>
    <key>WorkingDirectory</key><string>$ROOT</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PYTHONUNBUFFERED</key><string>1</string>
    </dict>
    <key>RunAtLoad</key><true/>
    <key>KeepAlive</key><true/>
    <key>ThrottleInterval</key><integer>10</integer>
    <key>StandardOutPath</key><string>$LOGDIR/ai-launchd.log</string>
    <key>StandardErrorPath</key><string>$LOGDIR/ai-launchd.log</string>
</dict>
</plist>
PLIST

launchctl bootout "gui/$UID_/$LABEL" 2>/dev/null
launchctl bootstrap "gui/$UID_" "$PLIST" || { echo "Không nạp được $LABEL"; exit 1; }
echo "Đã cài $LABEL — máy chủ AI sẽ tự chạy mỗi lần đăng nhập."

for _ in $(seq 1 30); do
    if curl -fsS --max-time 2 http://127.0.0.1:1102/health >/dev/null 2>&1; then
        echo "✅ Máy chủ AI đã lên."
        curl -s http://127.0.0.1:1102/health
        echo
        exit 0
    fi
    sleep 2
done
echo "⚠️ Chưa thấy máy chủ AI trả lời sau 60 giây. Xem nhật ký:"
echo "   tail -40 $LOGDIR/ai-launchd.log"
echo "   tail -40 $ROOT/.tunnel/ai.log"
exit 1
