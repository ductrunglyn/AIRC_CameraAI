#!/bin/bash
# Chạy một dịch vụ trong vòng tự khởi động lại, kèm ghi nhật ký.
#
# Vì sao cần file script thay vì nhồi vòng lặp thẳng vào `screen -X stuff`:
# chuỗi lệnh dài có dấu ===, dấu nháy và $(date) bị zsh tách sai, kết quả là vòng
# lặp không bao giờ chạy mà không hề báo lỗi rõ ràng. Đã xảy ra ngày 15/8 — backend
# sập là nằm im luôn dù tưởng đã có giám sát.
#
# Dùng:  ./scripts/supervise.sh backend|frontend|ai

set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE="${1:-}"
mkdir -p "$ROOT/.tunnel"

case "$SERVICE" in
    backend)
        DIR="$ROOT/backend"
        # KHÔNG chỉnh UV_THREADPOOL_SIZE. Giữ mặc định 4 của Node.
        #
        # Bể luồng libuv là nơi bcrypt native chạy khi kiểm mật khẩu, nên tăng nó
        # NGHE có vẻ tăng được số lượt đăng nhập mỗi giây. Đo riêng lẻ đúng là như
        # vậy: 4 luồng 57 lượt/giây, 6 luồng 77, 8 luồng 90.
        #
        # Nhưng đo TRÊN MÁY CHỦ THẬT ngày 27/8/2026 thì ngược lại — 4 luồng cho
        # 72-77 lượt/giây, 6 luồng chỉ 69-70. Phép đo riêng lẻ chạy trên một tiến
        # trình không làm gì khác; máy chủ thật còn phải phục vụ HTTP và chia CPU
        # với tiến trình AI đang chiếm sẵn ~1,5 lõi trong tổng số 8. Thêm luồng
        # băm chỉ làm chúng giành CPU của nhau và của camera.
        #
        # Bài học: đừng chốt tham số hiệu năng bằng phép đo tách rời hệ thống.
        # --exitcrash: không có cờ này thì nodemon bắt lỗi rồi ĐỨNG CHỜ, tiến trình
        # cha vẫn sống nên vòng lặp dưới đây không bao giờ kích hoạt, trong khi cổng
        # 8081 bỏ trống.
        CMD=(npx nodemon --exitcrash src/server.ts)
        LOG="$ROOT/.tunnel/backend.log"
        ;;
    frontend)
        DIR="$ROOT/frontend"
        CMD=(npm run start)
        LOG="$ROOT/.tunnel/frontend.log"
        ;;
    ai)
        DIR="$ROOT"
        CMD=(uvicorn main:app --port 1102)
        LOG="$ROOT/.tunnel/ai.log"
        ;;
    *)
        echo "Dùng: $0 backend|frontend|ai" >&2
        exit 2
        ;;
esac

cd "$DIR" || exit 1

while true; do
    echo "=== khoi dong $(date '+%F %T') ===" >> "$LOG"
    "${CMD[@]}" 2>&1 | tee -a "$LOG"
    code=${PIPESTATUS[0]}
    echo "!!! $SERVICE THOAT (ma $code) luc $(date '+%F %T'), khoi dong lai sau 3s" | tee -a "$LOG"
    sleep 3
done
