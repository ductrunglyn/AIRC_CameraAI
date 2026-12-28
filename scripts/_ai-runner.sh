#!/bin/bash
# Lớp chạy máy chủ AI bên trong screen.
#
# Tách thành tệp RIÊNG thay vì nhét vào `screen -dmS bash -c "..."`: chuỗi lồng ba
# lớp nháy rất dễ sai mà lại hỏng lặng lẽ. Lần trước `\$PATH` nằm trong nháy đơn
# nên biến thành chuỗi ký tự, PATH mất sạch, và cả `tee`, `date`, `sleep` đều
# không tìm thấy — screen sống nhưng máy chủ không bao giờ lên.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PY_ENV="$HOME/anaconda3/envs/AIRC_Camera"

# Đưa bin của env lên ĐẦU PATH, giữ nguyên phần còn lại. Dùng cách này thay cho
# `conda activate` vì lệnh đó hỏng dưới môi trường của Terminal.
export PATH="$PY_ENV/bin:$PATH"

cd "$ROOT" || exit 1
exec ./scripts/supervise.sh ai
