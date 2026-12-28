#!/bin/bash
# Bật TOÀN BỘ hệ thống Smart Camera bằng một lệnh, theo đúng thứ tự phụ thuộc.
#
# Script này AN TOÀN KHI CHẠY LẠI: dịch vụ nào đang sống thì để yên, chỉ bật cái
# đang thiếu. Vì vậy khi có một dịch vụ chết, cứ chạy lại lệnh này là xong, không
# cần biết cái nào chết.
#
# THỨ TỰ QUAN TRỌNG. MongoDB và Redis phải có trước, vì backend thoát ngay khi
# không nối được MongoDB, còn máy chủ AI ghi khung hình vào Redis. Bật ngược thứ
# tự thì hai dịch vụ kia sập rồi vòng giám sát cứ bật lại trong vô vọng.
#
# Dùng:  ./scripts/start-all.sh              bật hệ thống chạy trong máy
#        ./scripts/start-all.sh --tunnel     bật thêm đường ra Internet
#        ./scripts/start-all.sh --rebuild-fe build lại giao diện rồi mới bật
#        ./scripts/start-all.sh --status     chỉ xem tình trạng, không đụng gì

set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1
PY_ENV="${PY_ENV:-$HOME/anaconda3/envs/AIRC_Camera}"
PROXY_PORT="${PROXY_PORT:-8090}"
mkdir -p .tunnel

WANT_TUNNEL=0; WANT_REBUILD=0; ONLY_STATUS=0
for a in "$@"; do
    case "$a" in
        --tunnel)     WANT_TUNNEL=1 ;;
        --rebuild-fe) WANT_REBUILD=1 ;;
        --status)     ONLY_STATUS=1 ;;
        *) echo "Không hiểu tham số: $a" >&2; exit 2 ;;
    esac
done

buoc()  { printf '\n\033[1m▶ %s\033[0m\n' "$*"; }
ok()    { printf '  \033[32m✓\033[0m %s\n' "$*"; }
canh()  { printf '  \033[33m!\033[0m %s\n' "$*"; }
loi()   { printf '  \033[31m✗\033[0m %s\n' "$*"; }

dang_nghe()  { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t >/dev/null 2>&1; }
screen_song() { screen -ls 2>/dev/null | grep -q "\.$1[[:space:]]"; }

cho_cong() {   # cho_cong <cổng> <tên> <số giây>
    local cong="$1" ten="$2" han="${3:-30}"
    for _ in $(seq 1 "$han"); do
        dang_nghe "$cong" && { ok "$ten đã lên (cổng $cong)"; return 0; }
        sleep 1
    done
    loi "$ten KHÔNG lên sau ${han}s"
    return 1
}

# ─────────────────────────────────────────────────────────────────────────────
if [ "$ONLY_STATUS" = "0" ]; then

buoc "1/6  Cơ sở dữ liệu và bộ nhớ đệm"
# MongoDB và Redis chạy bằng brew services chứ không gọi tay: chạy tay thì tắt
# Terminal là mất, và sau khi khởi động lại máy không có gì bật chúng lên.
if dang_nghe 27017; then ok "MongoDB đang chạy"
else
    canh "MongoDB chưa chạy — đang bật"
    brew services start mongodb-community >/dev/null 2>&1
    cho_cong 27017 "MongoDB" 30 || { loi "Xem: brew services list"; exit 1; }
fi
if dang_nghe 6379; then ok "Redis đang chạy"
else
    canh "Redis chưa chạy — đang bật"
    brew services start redis >/dev/null 2>&1
    cho_cong 6379 "Redis" 20 || { loi "Xem: brew services list"; exit 1; }
fi

buoc "2/6  Máy chủ AI (launchd — giữ quyền camera)"
# PHẢI chạy dưới launchd. Quyền camera của macOS gắn với tiến trình đứng đầu chuỗi
# khởi chạy; chạy trong screen mở từ Terminal thì quyền là của Terminal và mất sau
# mỗi lần khởi động lại máy. Xem scripts/install-ai-launchd.sh.
if [ ! -f "$HOME/Library/LaunchAgents/sc.ai.plist" ]; then
    canh "Chưa cài LaunchAgent sc.ai — đang cài"
    ./scripts/install-ai-launchd.sh
elif dang_nghe 1102; then
    ok "Máy chủ AI đang chạy"
else
    canh "Máy chủ AI không trả lời — khởi động lại"
    launchctl kickstart -k "gui/$(id -u)/sc.ai" 2>/dev/null
    cho_cong 1102 "Máy chủ AI" 60 || canh "Xem ~/Library/Logs/SmartCamera/ai-launchd.log và .tunnel/ai.log"
fi

buoc "3/6  Backend (cổng 8081)"
if dang_nghe 8081; then ok "Backend đang chạy"
else
    screen_song be && { canh "screen 'be' còn sống nhưng không nghe cổng — dọn"; screen -S be -X quit; sleep 1; screen -wipe >/dev/null 2>&1; }
    screen -dmS be bash -lc './scripts/supervise.sh backend'
    cho_cong 8081 "Backend" 60 || { loi "Xem .tunnel/backend.log"; exit 1; }
fi

buoc "4/6  Frontend (cổng 3001)"
if [ "$WANT_REBUILD" = "1" ] || [ ! -f frontend/.next/BUILD_ID ]; then
    # KHÔNG build khi bản cũ đang chạy: next build thay mới thư mục .next ngay dưới
    # chân tiến trình đang phục vụ, và bản đang chạy sẽ trả 404 cho mọi tệp
    # JavaScript của nó. Dừng trước, build, rồi mới bật lại.
    canh "Cần build lại giao diện — dừng bản đang chạy trước"
    screen -S fe -X quit 2>/dev/null; sleep 1; screen -wipe >/dev/null 2>&1
    pkill -f "supervise.sh frontend" 2>/dev/null
    pkill -f "next-server" 2>/dev/null
    sleep 2
    ( cd frontend && npx next build ) || { loi "Build giao diện thất bại"; exit 1; }
    ok "Đã build xong"
fi
if dang_nghe 3001; then ok "Frontend đang chạy"
else
    # Tiến trình next có thể còn sống mà KHÔNG còn cổng đang nghe — vòng giám sát
    # chỉ bật lại khi tiến trình THOÁT nên nó không cứu được ca này. Dọn tay.
    if screen_song fe || pgrep -f "next-server" >/dev/null; then
        canh "Có tiến trình frontend cũ nhưng không nghe cổng 3001 — dọn"
        screen -S fe -X quit 2>/dev/null; sleep 1; screen -wipe >/dev/null 2>&1
        pkill -f "supervise.sh frontend" 2>/dev/null
        pkill -f "next-server" 2>/dev/null
        pkill -f "node start.js" 2>/dev/null
        sleep 2
    fi
    screen -dmS fe bash -lc './scripts/supervise.sh frontend'
    cho_cong 3001 "Frontend" 60 || { loi "Xem .tunnel/frontend.log"; exit 1; }
fi

buoc "5/6  Giám sát, sao lưu, dọn dung lượng"
if screen_song ops; then ok "screen 'ops' đang chạy"
else
    screen -dmS ops bash -lc './scripts/ops.sh'
    sleep 1
    screen_song ops && ok "Đã bật giám sát" || canh "Không bật được screen 'ops'"
fi

buoc "6/6  Đường ra Internet"
if [ "$WANT_TUNNEL" = "1" ]; then
    CU="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' .tunnel/cloudflared.log 2>/dev/null | tail -1)"
    dang_nghe "$PROXY_PORT" || { PROXY_PORT="$PROXY_PORT" nohup node scripts/tunnel-proxy.js > .tunnel/proxy.log 2>&1 & sleep 2; }
    dang_nghe "$PROXY_PORT" && ok "Proxy gộp đang chạy (cổng $PROXY_PORT)" || canh "Proxy gộp không lên"
    if screen_song sc-tunnel; then ok "cloudflared đang chạy"
    else
        screen -dmS sc-tunnel bash -lc "cloudflared tunnel --url http://127.0.0.1:$PROXY_PORT --no-autoupdate 2>&1 | tee -a .tunnel/cloudflared.log"
        canh "Đang chờ Cloudflare cấp tên miền..."
        for _ in $(seq 1 20); do
            sleep 2
            MOI="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' .tunnel/cloudflared.log 2>/dev/null | tail -1)"
            [ -n "$MOI" ] && [ "$MOI" != "$CU" ] && break
        done
    fi

    # PHẢI ghi tên miền mới vào FE_BASE_URL của backend, nếu không CORS chặn.
    #
    # Trình duyệt gửi header Origin cho cả POST cùng nguồn, nên backend đối chiếu
    # Origin với FE_BASE_URL và từ chối mọi thứ không khớp. Bỏ bước này thì trang
    # web MỞ ĐƯỢC bình thường — chỉ riêng đăng nhập im lặng thất bại, và triệu
    # chứng đó chẳng chỉ về phía tunnel chút nào. Đã mất công tìm một lần.
    #
    # KHÔNG đụng vào NEXT_PUBLIC_API_BASE_URL của frontend: giá trị đúng của nó là
    # "/api" (đường dẫn tương đối). Ghi tên miền vào đó là mỗi lần đổi tunnel phải
    # build lại cả giao diện, vì NEXT_PUBLIC_* bị nướng cứng vào bundle lúc build.
    MOI="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' .tunnel/cloudflared.log 2>/dev/null | tail -1)"
    if [ -n "$MOI" ]; then
        DANG_CO="$(grep -E '^FE_BASE_URL=' backend/.env | head -1 | cut -d= -f2-)"
        if [ "$DANG_CO" != "$MOI" ]; then
            sed -i '' -E "s|^FE_BASE_URL=.*|FE_BASE_URL=$MOI|" backend/.env
            ok "Đã cập nhật FE_BASE_URL -> $MOI"
            canh "Khởi động lại backend để nhận tên miền mới..."
            screen -S be -X quit 2>/dev/null; sleep 1; screen -wipe >/dev/null 2>&1
            pkill -f "supervise.sh backend" 2>/dev/null
            pkill -f "nodemon --exitcrash" 2>/dev/null
            sleep 2
            screen -dmS be bash -lc './scripts/supervise.sh backend'
            cho_cong 8081 "Backend" 60
        else
            ok "FE_BASE_URL đã đúng"
        fi
    fi
else
    ok "Bỏ qua (thêm --tunnel nếu cần mở ra ngoài)"
fi

fi  # hết phần ONLY_STATUS
# ─────────────────────────────────────────────────────────────────────────────

printf '\n\033[1m═══ TÌNH TRẠNG ═══\033[0m\n'
kiem_tra() {   # kiem_tra <nhãn> <url> <chuỗi phải có>
    local nhan="$1" url="$2" can="${3:-}" body
    body="$(curl -s --max-time 8 "$url" 2>/dev/null)"
    if [ -z "$body" ]; then loi "$nhan — không trả lời  ($url)"; return 1; fi
    if [ -n "$can" ] && ! printf '%s' "$body" | grep -q "$can"; then
        loi "$nhan — trả lời nhưng không khoẻ: $(printf '%s' "$body" | head -c 120)"; return 1
    fi
    ok "$nhan"
}
kiem_tra "MongoDB + Redis + Backend" "http://127.0.0.1:8081/api/health" '"status":"ok"'
kiem_tra "Máy chủ AI + mô hình"      "http://127.0.0.1:1102/health"     '"status":"ok"'
dang_nghe 3001 && ok "Frontend (cổng 3001)" || loi "Frontend — cổng 3001 không có ai nghe"

# /health xanh KHÔNG chứng minh camera dùng được — phải đếm camera đang quay thật.
DANG_QUAY="$(curl -s --max-time 8 http://127.0.0.1:1102/cameras/running 2>/dev/null \
    | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("count",0));[print("     -",c["camera_name"],c["state"]) for c in d.get("cameras",[])]' 2>/dev/null)"
[ -n "$DANG_QUAY" ] && printf '  \033[36m•\033[0m camera đang quay: %s\n' "$DANG_QUAY"

printf '\n  Trong máy   : http://localhost:3001\n'
URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' .tunnel/cloudflared.log 2>/dev/null | tail -1)"
[ -n "$URL" ] && printf '  Ngoài mạng  : %s\n' "$URL"
printf '  Nhật ký     : tail -f .tunnel/{backend,frontend,ai}.log\n\n'
