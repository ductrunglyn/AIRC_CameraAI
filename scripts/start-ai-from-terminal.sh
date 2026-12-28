#!/bin/bash
# Khởi động máy chủ AI TỪ Terminal.app để macOS cấp quyền camera.
#
# VÌ SAO PHẢI CHẠY TỪ TERMINAL
# macOS cấp quyền camera cho ỨNG DỤNG đứng đầu chuỗi khởi chạy, không phải cho
# python. Tiến trình do tác nhân tự động sinh ra không kế thừa được quyền đó, và
# vì không có giao diện nên hộp thoại xin quyền bị từ chối ngay:
#
#     OpenCV: not authorized to capture video (status 0), requesting...
#
# OPENCV_AVFOUNDATION_SKIP_AUTH=1 KHÔNG cứu được: nó chỉ bỏ bước xin quyền chứ
# không cấp quyền. Cách duy nhất là chạy từ một ứng dụng hiện được hộp thoại.
#
# KHÔNG dùng `conda activate`: dưới môi trường của Terminal lệnh này hỏng lặng lẽ,
# screen chết ngay và không để lại dòng log nào. Gọi thẳng uvicorn trong env.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PY_ENV="$HOME/anaconda3/envs/AIRC_Camera"
BOOT_LOG="$ROOT/.tunnel/ai-boot.log"

if [ ! -x "$PY_ENV/bin/uvicorn" ]; then
    echo "Không thấy $PY_ENV/bin/uvicorn — kiểm tra lại env AIRC_Camera." >&2
    exit 1
fi

# Dọn mọi tiến trình cũ: screen cũ mang sai quyền, và nếu còn giữ cổng 1102 thì
# tiến trình mới không lên được.
screen -S Camera -X quit >/dev/null 2>&1
sleep 1
screen -wipe >/dev/null 2>&1
OLD=$(lsof -nP -iTCP:1102 -sTCP:LISTEN -t 2>/dev/null)
[ -n "$OLD" ] && { echo "$OLD" | xargs kill 2>/dev/null; sleep 3; }

cd "$ROOT" || exit 1
# Chạy qua supervise.sh chứ không gọi thẳng uvicorn: nó tự bật lại khi tiến trình
# chết. Gọi uvicorn trần thì một lần sập là máy chủ AI nằm im tới khi có người
# để ý.
#
# supervise.sh tìm `uvicorn` trên PATH, nên đưa bin của env lên đầu PATH thay vì
# dùng `conda activate` — lệnh đó hỏng lặng lẽ dưới môi trường của Terminal và làm
# screen chết ngay mà không để lại dòng log nào.
screen -dmS Camera bash -c "exec '$ROOT/scripts/_ai-runner.sh' >> '$BOOT_LOG' 2>&1"

sleep 4
if screen -ls | grep -q "\.Camera"; then
    echo "Đã tạo lại screen 'Camera' từ Terminal.app."
else
    echo "Screen không tạo được — xem $BOOT_LOG" >&2
fi
echo
echo "Nếu macOS hiện hộp thoại xin quyền Camera, hãy bấm Cho phép (Allow)."
echo "Log:  tail -f '$BOOT_LOG'"
