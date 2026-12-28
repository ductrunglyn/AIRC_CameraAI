#!/bin/sh
# Chép mô hình vào app trước khi build:
#  - 2 mô hình gốc của hệ thống (InsightFace buffalo_s): det_500m, w600k_mbf;
#  - bộ dò INT8 hiệu chỉnh bằng khung camera thật (state/bo_thu/models/det_int8_khung.onnx,
#    tạo bởi scripts/kpi/toi-uu-mo-hinh.py --chi-khung) cho cấu hình "INT8 + dò 384".
#    KHÔNG dùng det_int8.onnx: bản đó không thấy mặt nào trên khung camera thật.
# KHÔNG commit các tệp .onnx: giấy phép buffalo_s chỉ cho nghiên cứu phi thương mại.
set -e
GOC="$(cd "$(dirname "$0")/.." && pwd)"
NGUON="${INSIGHTFACE_HOME:-$HOME/.insightface}/models/buffalo_s"
DICH="$GOC/assets/models"
mkdir -p "$DICH"
cp "$NGUON/det_500m.onnx" "$NGUON/w600k_mbf.onnx" "$DICH/"
cp "$GOC/../state/bo_thu/models/det_int8_khung.onnx" "$DICH/det_500m_int8.onnx"
ls -la "$DICH"
