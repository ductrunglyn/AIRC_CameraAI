#!/bin/bash
# Tác vụ vận hành nền: giám sát liên tục + các việc theo lịch hằng ngày.
#
# Vì sao không dùng launchd:
#   Dự án nằm trong ~/Desktop, mà macOS bảo vệ thư mục này bằng cơ chế quyền riêng
#   tư (TCC). Tiến trình nền do launchd sinh ra không có phiên giao diện để hỏi
#   người dùng, nên lời gọi mở tệp bị TREO VÔ HẠN — không lỗi, không thoát, chỉ
#   đứng im. Đã kiểm chứng ngày 17/8: agent đọc script từ /tmp chạy bình thường,
#   cùng agent đó đọc từ ~/Desktop thì kẹt ở uv_fs_open và không bao giờ chạy một
#   dòng nào.
#
#   Chạy trong screen thì kế thừa phiên đăng nhập của người dùng, vốn đã có quyền
#   với Desktop, nên không vướng.
#
#   Muốn tự khởi động cùng máy thật sự, xem phần cuối ../Tai-lieu/OPERATIONS.md.
#
# Dùng:  ./scripts/ops.sh

set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1
mkdir -p .tunnel

BACKUP_HOUR="${BACKUP_HOUR:-2}"
BACKUP_MIN="${BACKUP_MIN:-30}"
ROTATE_HOUR="${ROTATE_HOUR:-3}"
# Mail báo cáo: ai đã đến, lúc nào, kèm ảnh mặt rõ nhất (scripts/daily-report.js).
# Hai lần mỗi ngày: DAILY_REPORT_NOON (12:00) buổi sáng; DAILY_REPORT_END (16:30) buổi
# chiều kèm tổng hợp cả ngày. Hai mốc đặt trong .tunnel/monitor.env — đọc lại mỗi vòng,
# sửa tệp là có hiệu lực, không cần bật lại ops. DAILY_REPORT=off để tắt.
DAILY_REPORT="${DAILY_REPORT:-on}"

# Đọc mốc giờ HH:MM từ monitor.env; sai dạng hoặc không có thì dùng mặc định.
doc_gio() {
    local v
    v=$(grep -E "^[[:space:]]*$1[[:space:]]*=" "$ROOT/.tunnel/monitor.env" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d " \"'\r")
    if [[ "$v" =~ ^[0-9]{1,2}:[0-9]{2}$ ]]; then echo "$v"; else echo "$2"; fi
}
phut_cua() { local h=${1%%:*} m=${1##*:}; echo $((10#$h * 60 + 10#$m)); }
# Thứ trong tuần từ monitor.env: 0 = Chủ nhật … 6 = Thứ Bảy (như `date +%w`).
doc_thu() {
    local v
    v=$(grep -E "^[[:space:]]*$1[[:space:]]*=" "$ROOT/.tunnel/monitor.env" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d " \"'\r")
    if [[ "$v" =~ ^[0-6]$ ]]; then echo "$v"; else echo "$2"; fi
}
TEN_THU=("Chủ nhật" "Thứ Hai" "Thứ Ba" "Thứ Tư" "Thứ Năm" "Thứ Sáu" "Thứ Bảy")
LOG="$ROOT/.tunnel/ops.log"

say() { echo "[$(date '+%F %T')] $*" | tee -a "$LOG"; }

# --- hai bộ canh chạy nền, mỗi bộ tự bật lại nếu chết ---
#   monitor.js      canh SỨC KHOẺ DỊCH VỤ  (backend chết chưa)
#   event-alerts.js canh NỘI DUNG           (camera thấy gì nghiêm trọng không)
# Hai việc khác hẳn nhau nên tách hai tiến trình: một bên hỏng không kéo bên kia.
# KHÔNG lấy PID bằng $(...): thay thế lệnh chờ tiến trình con đóng luồng ra, mà
# tiến trình nền ở đây chạy mãi nên cả script treo ngay dòng đầu — im lặng, không
# lỗi. Chạy nền trực tiếp rồi đọc $! là xong.
run_forever() {
    local script="$1" name="$2"
    shift 2
    while true; do
        node "$ROOT/scripts/$script" "$@" >> "$ROOT/.tunnel/$name.stdout.log" 2>&1
        echo "[$(date '+%F %T')] $name thoát, bật lại sau 5s" >> "$LOG"
        sleep 5
    done
}

run_forever monitor.js monitor &
MONITOR_PID=$!
run_forever event-alerts.js event-alerts &
EVENTS_PID=$!
# NGƯỜI DỌN CLOUDINARY CỐ Ý KHÔNG CHẠY Ở ĐÂY. Đừng thêm vào nếu chưa đọc hết.
#
# Ngày 27/8/2026 tôi thêm nó vào đúng chỗ này và nó xoá vĩnh viễn 747 đoạn video
# có người — toàn bộ kho video của hệ thống. Hai lý do cộng lại:
#
#   1. api.usage() của Cloudinary trả về số ĐÃ CACHE, trễ hàng chục phút. Vừa
#      xoá tay 4 GB xong thì nó vẫn báo 83%, người dọn tin và xoá tiếp 6 GB nữa.
#      Đã chặn bằng trần mỗi lượt trong cleanup-cloudinary.js, nhưng độ trễ thì
#      không sửa được từ phía mình.
#
#   2. Chặng 2 xoá HẲN bản ghi nào "không có video quá 1 giờ". Bản ghi đã khôi
#      phục lại từ sao lưu đều rơi vào diện đó — bật lên là mất lần thứ hai.
#
# Muốn dọn thì chạy tay và XEM TRƯỚC, sau khi đã đối chiếu dung lượng thật bằng
# cách đếm tài nguyên chứ không tin api.usage():
#
#   node scripts/cleanup-cloudinary.js            # xem trước
#   node scripts/cleanup-cloudinary.js --apply    # xoá thật
trap 'kill $MONITOR_PID $EVENTS_PID 2>/dev/null' EXIT

say "=== ops bắt đầu ==="
say "giám sát dịch vụ: pid $MONITOR_PID | canh sự kiện: pid $EVENTS_PID"
say "sao lưu: $(printf '%02d:%02d' "$BACKUP_HOUR" "$BACKUP_MIN") hằng ngày | xoay nhật ký: $(printf '%02d:00' "$ROTATE_HOUR") | mail báo cáo: $([ "$DAILY_REPORT" = "on" ] && echo "$(doc_gio DAILY_REPORT_NOON 12:00) và $(doc_gio DAILY_REPORT_END 16:30), tuần: ${TEN_THU[$(doc_thu WEEKLY_REPORT_DAY 0)]} $(doc_gio WEEKLY_REPORT_TIME 17:00)" || echo tắt)"

LAST_BACKUP=""
LAST_ROTATE=""

# Gửi mail một buổi nếu đã tới giờ và hôm nay buổi đó chưa gửi. $1 = sang | chieu, $2 = HH:MM.
# Từ giờ hẹn TRỞ ĐI, không chỉ một cửa sổ 5 phút như sao lưu: máy bật lại lúc 18:00 vẫn
# gửi bù cả hai buổi. daily-report.js tự nhớ buổi nào đã gửi (.tunnel/daily-report.state.json),
# nên bật lại ops cũng không gửi trùng.
# Mã thoát: 0 xong · 1 lỗi tạm (mạng, SMTP) thử lại sau 10 phút · 2 chưa cấu hình email.
bao_cao_buoi() {
    local phien="$1" gio="$2" da thu rc
    eval "da=\${DA_GUI_$phien:-}; thu=\${THU_LAI_$phien:-0}"
    [ "$da" = "$TODAY" ] && return
    [ $((NOW_H * 60 + NOW_M)) -ge "$(phut_cua "$gio")" ] || return
    [ "$(date +%s)" -ge "$thu" ] || return
    node "$ROOT/scripts/daily-report.js" --if-due --session "$phien" >> "$ROOT/.tunnel/daily-report.stdout.log" 2>&1
    rc=$?
    if [ "$rc" -eq 1 ]; then
        say "mail báo cáo buổi $phien lỗi — thử lại sau 10 phút (.tunnel/daily-report.log)"
        eval "THU_LAI_$phien=$(( $(date +%s) + 600 ))"
    else
        [ "$rc" -eq 2 ] && say "mail báo cáo: chưa cấu hình email trong .tunnel/monitor.env"
        [ "$rc" -eq 0 ] && say "mail báo cáo buổi $phien: xong"
        eval "DA_GUI_$phien=$TODAY"
    fi
}

# Mail thống kê tuần (26/10/2026): ngày WEEKLY_REPORT_DAY (mặc định 0 = Chủ nhật) từ
# WEEKLY_REPORT_TIME (17:00) trở đi; máy tắt đúng hôm đó thì 1–2 ngày sau gửi bù trọn
# tuần. Tuần nào đã gửi do daily-report.js tự nhớ (khoá "tuan" trong .tunnel/daily-report.state.json),
# nên ngày gửi bù gọi một lần là nó tự bỏ qua nếu tuần đó đã gửi rồi.
bao_cao_tuan() {
    local thu gio lech rc
    [ "${DA_GUI_tuan:-}" = "$TODAY" ] && return
    [ "$(date +%s)" -ge "${THU_LAI_tuan:-0}" ] || return
    thu=$(doc_thu WEEKLY_REPORT_DAY 0)
    gio=$(doc_gio WEEKLY_REPORT_TIME 17:00)
    lech=$(( ($(date +%w) - thu + 7) % 7 ))
    if [ "$lech" -eq 0 ]; then
        [ $((NOW_H * 60 + NOW_M)) -ge "$(phut_cua "$gio")" ] || return
    elif [ "$lech" -gt 2 ]; then
        return
    fi
    node "$ROOT/scripts/daily-report.js" --if-due --session tuan >> "$ROOT/.tunnel/daily-report.stdout.log" 2>&1
    rc=$?
    if [ "$rc" -eq 1 ]; then
        say "mail báo cáo tuần lỗi — thử lại sau 10 phút (.tunnel/daily-report.log)"
        THU_LAI_tuan=$(( $(date +%s) + 600 ))
    else
        [ "$rc" -eq 2 ] && say "mail báo cáo tuần: chưa cấu hình email trong .tunnel/monitor.env"
        DA_GUI_tuan=$TODAY
    fi
}

while true; do
    NOW_H=$(date +%-H)
    NOW_M=$(date +%-M)
    TODAY=$(date +%F)

    # Cửa sổ 5 phút, kèm cờ ngày để không chạy hai lần trong cùng một ngày.
    if [ "$NOW_H" -eq "$BACKUP_HOUR" ] && [ "$NOW_M" -ge "$BACKUP_MIN" ] \
       && [ "$NOW_M" -lt $((BACKUP_MIN + 5)) ] && [ "$LAST_BACKUP" != "$TODAY" ]; then
        say "chạy sao lưu theo lịch"
        "$ROOT/scripts/backup.sh" >> "$LOG" 2>&1 && say "sao lưu xong" || say "SAO LƯU THẤT BẠI"
        LAST_BACKUP="$TODAY"
    fi

    if [ "$NOW_H" -eq "$ROTATE_HOUR" ] && [ "$NOW_M" -lt 5 ] && [ "$LAST_ROTATE" != "$TODAY" ]; then
        say "xoay vòng nhật ký"
        "$ROOT/scripts/rotate-logs.sh" >> "$LOG" 2>&1
        LAST_ROTATE="$TODAY"
    fi

    if [ "$DAILY_REPORT" = "on" ]; then
        bao_cao_buoi sang "$(doc_gio DAILY_REPORT_NOON 12:00)"
        bao_cao_buoi chieu "$(doc_gio DAILY_REPORT_END 16:30)"
        bao_cao_tuan
    fi

    sleep 60
done
