#!/usr/bin/env bash
# Mở hệ thống Smart Camera ra Internet qua một tunnel Cloudflare duy nhất.
#
#   cloudflared  ->  scripts/tunnel-proxy.js (8090)  ->  /api/* : backend 8081
#                                                    ->  /*     : frontend 3001
#
# URL của trycloudflare đổi mỗi lần chạy, nên script tự ghi lại URL mới vào
# frontend/.env (NEXT_PUBLIC_API_BASE_URL) và backend/.env (FE_BASE_URL).
#
# Dùng:  bash scripts/start-tunnel.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROXY_PORT="${PROXY_PORT:-8090}"
LOG_DIR="$ROOT/.tunnel"
mkdir -p "$LOG_DIR"

command -v cloudflared >/dev/null || { echo "❌ Chưa cài cloudflared: brew install cloudflared"; exit 1; }

# 1. Reverse proxy gộp FE + BE về một hostname
if lsof -nP -iTCP:"$PROXY_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "✅ Proxy đã chạy sẵn ở cổng $PROXY_PORT"
else
    echo "▶️  Khởi động proxy ở cổng $PROXY_PORT..."
    PROXY_PORT="$PROXY_PORT" nohup node "$ROOT/scripts/tunnel-proxy.js" > "$LOG_DIR/proxy.log" 2>&1 &
    sleep 2
fi

# 2. Tunnel
echo "▶️  Khởi động cloudflared..."
: > "$LOG_DIR/tunnel.log"
nohup cloudflared tunnel --url "http://127.0.0.1:$PROXY_PORT" --no-autoupdate > "$LOG_DIR/tunnel.log" 2>&1 &

URL=""
for _ in $(seq 1 30); do
    sleep 2
    URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG_DIR/tunnel.log" | head -1 || true)"
    [ -n "$URL" ] && break
done
[ -n "$URL" ] || { echo "❌ Không lấy được URL. Xem $LOG_DIR/tunnel.log"; exit 1; }

HOST="${URL#https://}"

# 3. Ghi URL mới vào backend/.env
#
# KHÔNG đụng vào NEXT_PUBLIC_API_BASE_URL của frontend. Giá trị đúng của nó là
# "/api" — đường dẫn tương đối, để trình duyệt gọi cùng tên miền với trang rồi
# Next chuyển tiếp về backend (xem rewrites trong next.config.js). Ghi tên miền
# tunnel vào đó sẽ buộc phải build lại frontend mỗi lần đổi tunnel, vì
# NEXT_PUBLIC_* được nhúng cứng lúc build chứ không đọc lúc chạy.
sed -i '' -E "s|^FE_BASE_URL=.*|FE_BASE_URL=$URL|" "$ROOT/backend/.env"

cat <<EOF

──────────────────────────────────────────────────────────────
🌐  $URL
──────────────────────────────────────────────────────────────

Đã cập nhật:
  frontend/.env  NEXT_PUBLIC_API_BASE_URL=$URL/api
  backend/.env   FE_BASE_URL=$URL

⚠️  PHẢI khởi động lại backend và frontend thì URL mới có hiệu lực
    (NEXT_PUBLIC_* được nhúng vào bundle lúc dev server khởi động):

  screen -r be    ->  Ctrl+C, rồi: npm run dev
  screen -r fe    ->  Ctrl+C, rồi: TUNNEL_HOST=$HOST npm run dev

Dừng tunnel:  pkill -f cloudflared && pkill -f tunnel-proxy.js
EOF
