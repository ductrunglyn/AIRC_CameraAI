#!/bin/bash
# Xoay vòng nhật ký trong .tunnel/.
#
# Vì sao cần: các dịch vụ ghi qua `tee -a` nên tệp chỉ lớn lên, không bao giờ nhỏ
# lại. ai.log đã đạt 1,8 MB sau hai ngày; để vài tháng là hàng trăm MB và mở ra
# đọc cũng không nổi. Quan trọng hơn, ổ đầy sẽ làm sập MongoDB.
#
# Không dùng newsyslog của macOS vì nó cần quyền quản trị và cấu hình toàn máy;
# script này chạy dưới quyền người dùng thường và chỉ động vào thư mục của dự án.
#
# Cách xoay: đổi tên tệp hiện tại thành .1, .2 … rồi TRUNCATE tệp gốc thay vì xoá.
# Phải truncate chứ không được xoá — tiến trình `tee` đang giữ mô tả tệp, xoá đi
# thì nó vẫn ghi vào tệp vô hình và dung lượng không hề được giải phóng.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="$ROOT/.tunnel"
MAX_MB="${LOG_MAX_MB:-20}"
KEEP="${LOG_KEEP:-5}"

cd "$DIR" 2>/dev/null || exit 0

for f in *.log; do
    [ -e "$f" ] || continue
    size_mb=$(( $(stat -f%z "$f") / 1048576 ))
    [ "$size_mb" -lt "$MAX_MB" ] && continue

    # Đẩy các bản cũ lùi một bậc, bản cuối cùng bị loại.
    rm -f "$f.$KEEP.gz"
    i=$((KEEP - 1))
    while [ "$i" -ge 1 ]; do
        [ -e "$f.$i.gz" ] && mv "$f.$i.gz" "$f.$((i + 1)).gz"
        i=$((i - 1))
    done

    cp "$f" "$f.1"
    : > "$f"          # truncate, KHÔNG xoá — xem giải thích ở đầu tệp
    gzip -f "$f.1"
    echo "[$(date '+%F %T')] đã xoay $f (${size_mb} MB)"
done
