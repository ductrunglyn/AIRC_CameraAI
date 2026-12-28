#!/bin/bash
# Sao lưu MongoDB, kèm KIỂM TRA KHÔI PHỤC ngay sau khi tạo.
#
# Vì sao có bước kiểm tra khôi phục: một bản sao lưu chưa từng được khôi phục thử
# thì chưa phải bản sao lưu, chỉ là một tệp mà ta hy vọng là dùng được. Script này
# nạp bản vừa tạo vào một cơ sở dữ liệu tạm, đếm số bản ghi, so với bản gốc, rồi
# xoá cơ sở dữ liệu tạm đi. Sai lệch là báo lỗi ngay hôm đó chứ không phải vào
# ngày ta thật sự cần đến bản sao lưu.
#
# Dùng:
#   ./scripts/backup.sh            sao lưu + kiểm tra khôi phục
#   ./scripts/backup.sh --no-verify   chỉ sao lưu (nhanh hơn)

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB="${BACKUP_DB:-TrienLamDB}"
URI="${BACKUP_URI:-mongodb://127.0.0.1:27017/$DB}"
DEST="${BACKUP_DIR:-$HOME/Desktop/AIRC-Camera/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
LOG="$ROOT/.tunnel/backup.log"
VERIFY=1
[ "${1:-}" = "--no-verify" ] && VERIFY=0

mkdir -p "$DEST" "$ROOT/.tunnel"

say() { echo "[$(date '+%F %T')] $*" | tee -a "$LOG"; }
fail() { say "LỖI: $*"; exit 1; }

STAMP="$(date +%Y%m%d_%H%M%S)"
OUT="$DEST/$STAMP"

say "=== Bắt đầu sao lưu $DB ==="

mongodump --uri="$URI" --out="$OUT" --quiet || fail "mongodump thất bại"

# Nén lại: thư mục bson rời rạc vừa tốn inode vừa khó chuyển đi nơi khác.
tar -czf "$OUT.tar.gz" -C "$DEST" "$STAMP" && rm -rf "$OUT"
SIZE="$(du -h "$OUT.tar.gz" | cut -f1)"
say "đã tạo $OUT.tar.gz ($SIZE)"

# ---------- kiểm tra khôi phục ----------
if [ "$VERIFY" = "1" ]; then
    TMPDB="verify_${STAMP}"
    WORK="$(mktemp -d)"
    trap 'rm -rf "$WORK"; mongosh --quiet --eval "db.getSiblingDB(\"$TMPDB\").dropDatabase()" >/dev/null 2>&1 || true' EXIT

    tar -xzf "$OUT.tar.gz" -C "$WORK"
    # PHẢI trỏ vào thư mục GỐC của bản dump (chứa thư mục con tên cơ sở dữ liệu),
    # không phải vào thẳng thư mục cơ sở dữ liệu. Không gian tên được suy ra từ
    # cấu trúc thư mục; trỏ sai một cấp thì --nsFrom không khớp gì cả và
    # mongorestore lặng lẽ khôi phục 0 bản ghi mà vẫn trả về mã thành công.
    mongorestore --quiet --nsFrom="$DB.*" --nsTo="$TMPDB.*" --dir="$WORK/$STAMP" >/dev/null 2>&1 \
        || fail "mongorestore thất bại — BẢN SAO LƯU KHÔNG DÙNG ĐƯỢC"

    # So số bản ghi từng collection giữa bản gốc và bản vừa khôi phục.
    DIFF="$(mongosh --quiet --eval "
        const src = db.getSiblingDB('$DB');
        const dst = db.getSiblingDB('$TMPDB');
        let bad = [];
        src.getCollectionNames().forEach(c => {
            const a = src.getCollection(c).countDocuments({});
            const b = dst.getCollection(c).countDocuments({});
            if (a !== b) bad.push(c + ': gốc ' + a + ' vs khôi phục ' + b);
        });
        print(bad.join(' | '));
    ")"

    if [ -n "$DIFF" ]; then
        fail "khôi phục ra số liệu KHÁC bản gốc -> $DIFF"
    fi

    TOTAL="$(mongosh --quiet --eval "
        const d = db.getSiblingDB('$TMPDB');
        print(d.getCollectionNames().reduce((s,c) => s + d.getCollection(c).countDocuments({}), 0));
    ")"
    say "kiểm tra khôi phục ĐẠT — $TOTAL bản ghi khớp hoàn toàn"
fi

# ---------- dọn bản cũ ----------
OLD="$(find "$DEST" -name "*.tar.gz" -type f -mtime +"$KEEP_DAYS" | wc -l | tr -d ' ')"
if [ "$OLD" -gt 0 ]; then
    find "$DEST" -name "*.tar.gz" -type f -mtime +"$KEEP_DAYS" -delete
    say "đã xoá $OLD bản sao lưu quá $KEEP_DAYS ngày"
fi

COUNT="$(find "$DEST" -name '*.tar.gz' | wc -l | tr -d ' ')"
say "=== Xong. Hiện giữ $COUNT bản sao lưu tại $DEST ==="
