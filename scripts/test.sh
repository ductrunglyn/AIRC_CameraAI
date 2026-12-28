#!/bin/bash
# Chạy toàn bộ kiểm thử: hợp đồng API, phụ thuộc frontend, luồng quay.
#
# Bộ kiểm thử này KHÔNG nhằm phủ hết mã nguồn. Mỗi bài tái hiện đúng một lỗi đã
# thật sự làm hỏng hệ thống, nên nó lớn lên theo những chỗ hay hỏng thật thay vì
# theo một chỉ tiêu đặt sẵn. Quy tắc: sửa lỗi nào thì thêm bài chặn lỗi đó.
#
# Dùng:  ./scripts/test.sh
#        ./scripts/test.sh --no-api   bỏ qua phần cần backend đang chạy

set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1

SKIP_API=0
[ "${1:-}" = "--no-api" ] && SKIP_API=1
FAILED=0

echo "════════════════════════════════════════════════════════"
echo " KIỂM THỬ PHỤ THUỘC FRONTEND"
echo "════════════════════════════════════════════════════════"
node --test tests/frontend-deps.test.js 2>&1 | tail -12
[ "${PIPESTATUS[0]}" != "0" ] && FAILED=1

echo
echo "════════════════════════════════════════════════════════"
echo " KIỂM THỬ MAIL BÁO CÁO HẰNG NGÀY + THỐNG KÊ TUẦN"
echo "════════════════════════════════════════════════════════"
node --test tests/daily-report.test.js tests/weekly-report.test.js 2>&1 | tail -12
[ "${PIPESTATUS[0]}" != "0" ] && FAILED=1

if [ "$SKIP_API" = "0" ]; then
    echo
    echo "════════════════════════════════════════════════════════"
    echo " KIỂM THỬ HỢP ĐỒNG API  (cần backend ở cổng 8081)"
    echo "════════════════════════════════════════════════════════"
    if curl -s -o /dev/null --max-time 5 http://127.0.0.1:8081/api/health; then
        node --test tests/api-contract.test.js 2>&1 | tail -12
        [ "${PIPESTATUS[0]}" != "0" ] && FAILED=1
    else
        echo " BỎ QUA — backend không chạy. Bật bằng: ./scripts/supervise.sh backend"
    fi
fi

echo
echo "════════════════════════════════════════════════════════"
echo " KIỂM THỬ LUỒNG QUAY VÀ THIẾT BỊ  (Python)"
echo "════════════════════════════════════════════════════════"
# Phải chạy bằng Python của env AIRC_Camera, không phải `python` trên PATH.
# Ngoài env đó, `python` là anaconda gốc — không có cv2/torch, nên toàn bộ bài
# Python đổ lỗi ModuleNotFoundError và trông y hệt như code bị hỏng.
PY="$HOME/anaconda3/envs/AIRC_Camera/bin/python"
[ -x "$PY" ] || PY=python
"$PY" -m unittest discover -s tests -p 'test_*.py' 2>&1 | grep -vE "^(Model filename|✅|🚀|⚠️|❌|📦|WARNING|W0000|I0000)" | tail -14
[ "${PIPESTATUS[0]}" != "0" ] && FAILED=1

echo
if [ "$FAILED" = "0" ]; then
    echo "════════ TẤT CẢ ĐỀU ĐẠT ════════"
else
    echo "════════ CÓ BÀI KHÔNG ĐẠT ════════"
fi
exit "$FAILED"
