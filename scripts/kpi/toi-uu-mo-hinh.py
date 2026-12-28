#!/usr/bin/env python3
"""Tạo các mô hình đã tối ưu cho KPI 8, vào state/bo_thu/models/.

  det_int8.onnx, rec_int8.onnx   Lượng tử hoá tĩnh INT8, định dạng QDQ, trọng số
                                 theo từng kênh. QDQ là định dạng mà các bộ tăng
                                 tốc trên điện thoại (NNAPI, XNNPACK, Core ML) đọc
                                 được; lượng tử hoá "động" thì không.
  det_fp16.onnx, rec_fp16.onnx   Chuyển trọng số sang FP16, giữ vào/ra FP32. Trên
                                 CPU máy tính FP16 thường CHẬM hơn; có ích trên
                                 GPU/NPU điện thoại — chỉ kết luận từ số đo ở đó.

Dữ liệu hiệu chỉnh INT8 lấy từ ẢNH HUẤN LUYỆN của kho (state/bo_thu/kho/), KHÔNG
lấy từ ảnh thử — hiệu chỉnh trên ảnh thử là học tủ, số đo chất lượng sẽ đẹp giả.

  det_int8_khung.onnx            Bộ dò INT8 làm lại ngày 28/12/2026. Bản det_int8 hiệu
                                 chỉnh chỉ bằng ảnh mặt CẮT SẴN (mặt to), nên trên khung
                                 camera thật nó bỏ sót 100% số mặt đủ cỡ nhận diện — mà
                                 bộ thử 363 ảnh cắt sẵn không hề cho thấy. Bản này hiệu
                                 chỉnh bằng khung camera thật (lay-khung-that.py) cùng
                                 ảnh cắt, và giữ các lớp đầu ra ở FP32.

Cần thư viện `onnx`, có trong môi trường riêng state/venv-kpi (không cài vào môi
trường đang chạy hệ thống):
    state/venv-kpi/bin/python scripts/kpi/toi-uu-mo-hinh.py
    state/venv-kpi/bin/python scripts/kpi/toi-uu-mo-hinh.py --chi-khung   # chỉ det_int8_khung
"""
import glob
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bo_thu as B  # noqa: E402

SO_ANH_HIEU_CHINH = 120
CO_DO = 480


def anh_kho():
    kho = B.doc_json(B.KHO_JSON) or []
    if not kho:
        raise SystemExit("Chưa có kho. Chạy trước: scripts/kpi/tao-bo-thu.py")
    # Rải đều qua mọi người, không dồn vào người có nhiều ảnh.
    idx = np.linspace(0, len(kho) - 1, min(SO_ANH_HIEU_CHINH, len(kho))).round().astype(int)
    for i in sorted(set(idx.tolist())):
        img = cv2.imread(os.path.join(B.THU_MUC, kho[i]["file"]))
        if img is not None:
            yield img


def blob_do(img):
    """Đúng tiền xử lý của FaceDetector.detect: độn viền như mot_anh, letterbox, chuẩn hoá."""
    vien = int(max(img.shape[:2]) * 0.5)
    img = cv2.copyMakeBorder(img, vien, vien, vien, vien, cv2.BORDER_REPLICATE)
    h, w = img.shape[:2]
    if h / w > 1:
        nh, nw = CO_DO, int(CO_DO * w / h)
    else:
        nw, nh = CO_DO, int(CO_DO * h / w)
    canvas = np.zeros((CO_DO, CO_DO, 3), np.uint8)
    canvas[:nh, :nw] = cv2.resize(img, (nw, nh))
    return cv2.dnn.blobFromImage(canvas, 1.0 / 128.0, (CO_DO, CO_DO), (127.5, 127.5, 127.5), swapRB=True)


def blob_khung(img, co):
    """Khung camera: đúng tiền xử lý của FaceDetector.detect, không độn viền."""
    h, w = img.shape[:2]
    nh, nw = (co, int(co * w / h)) if h / w > 1 else (int(co * h / w), co)
    canvas = np.zeros((co, co, 3), np.uint8)
    canvas[:nh, :nw] = cv2.resize(img, (nw, nh))
    return cv2.dnn.blobFromImage(canvas, 1.0 / 128.0, (co, co), (127.5, 127.5, 127.5), swapRB=True)


def lop_dau_ra(m):
    """Tên các nút từ Conv cuối cùng tới đầu ra. Điểm mặt và toạ độ có dải giá trị rất
    khác nhau giữa ba tầng; ép về 8 bit là mất hẳn điểm của mặt nhỏ."""
    sinh = {o: n for n in m.graph.node for o in n.output}
    bo, hang = set(), [o.name for o in m.graph.output]
    while hang:
        n = sinh.get(hang.pop())
        if n is None or n.name in bo:
            continue
        bo.add(n.name)
        if n.op_type != "Conv":
            hang += list(n.input)
    return sorted(bo)


def blob_nhan_dien(may):
    for img in anh_kho():
        vien = int(max(img.shape[:2]) * 0.5)
        pad = cv2.copyMakeBorder(img, vien, vien, vien, vien, cv2.BORDER_REPLICATE)
        dets = may.detector.detect(pad, 480)
        if not dets:
            continue
        _box, kps, _ = max(dets, key=lambda d: (d[0][2] - d[0][0]) * (d[0][3] - d[0][1]))
        chip = may._align(pad, kps, may.embedder.size)
        if chip is not None:
            yield cv2.dnn.blobFromImages([chip], 1.0 / 127.5, (112, 112), (127.5, 127.5, 127.5), swapRB=True)


class Doc:
    """CalibrationDataReader của onnxruntime."""

    def __init__(self, ten_vao, blobs):
        self.ds = iter([{ten_vao: b} for b in blobs])

    def get_next(self):
        return next(self.ds, None)


def luong_tu_int8(goc, dich, blobs, giu_dau_ra=False):
    import onnxruntime as ort
    from onnxruntime.quantization import CalibrationMethod, QuantFormat, QuantType, quantize_static
    from onnxruntime.quantization.shape_inference import quant_pre_process

    import onnx
    from onnx import version_converter

    # Mô hình gốc (buffalo_s) dùng opset 11; lượng tử hoá THEO KÊNH cần
    # DequantizeLinear có thuộc tính `axis`, chỉ có từ opset 13 — để nguyên thì mô
    # hình INT8 tạo ra nạp vào báo "Unrecognized attribute: axis".
    op13 = dich + ".op13.onnx"
    m = onnx.load(goc)
    if next((o.version for o in m.opset_import if o.domain in ("", "ai.onnx")), 13) < 13:
        m = version_converter.convert_version(m, 13)
    onnx.save(m, op13)
    tam = dich + ".pre.onnx"
    try:
        quant_pre_process(op13, tam, skip_symbolic_shape=True)
        nguon = tam
    except Exception as e:
        print(f"  (bỏ bước tiền xử lý: {e})")
        nguon = op13
    ten_vao = ort.InferenceSession(nguon, providers=["CPUExecutionProvider"]).get_inputs()[0].name
    them = {}
    if giu_dau_ra:
        them = {"nodes_to_exclude": lop_dau_ra(onnx.load(nguon)), "op_types_to_quantize": ["Conv"]}
        print(f"  giữ FP32 {len(them['nodes_to_exclude'])} nút đầu ra")
    quantize_static(nguon, dich, Doc(ten_vao, blobs), quant_format=QuantFormat.QDQ, **them,
                    per_channel=True, weight_type=QuantType.QInt8, activation_type=QuantType.QUInt8,
                    calibrate_method=CalibrationMethod.MinMax)
    for f in (tam, op13):
        if os.path.exists(f):
            os.remove(f)


def fp16(goc, dich):
    import onnx
    from onnxconverter_common import float16
    m = float16.convert_float_to_float16(onnx.load(goc), keep_io_types=True)
    onnx.save(m, dich)


def main():
    os.makedirs(B.THU_MUC_MODEL, exist_ok=True)
    det, rec = B._model_goc()

    print("INT8 bộ dò, hiệu chỉnh bằng khung camera thật…")
    khung = sorted(glob.glob(os.path.join(B.THU_MUC, "khung_hieu_chinh", "*.jpg")))
    if not khung:
        raise SystemExit("Chưa có khung hiệu chỉnh. Chạy trước: scripts/kpi/lay-khung-that.py")
    # Mỗi blob phải cùng cỡ để gộp thống kê; hiệu chỉnh ở 480 rồi dùng được ở cỡ khác.
    luong_tu_int8(det, os.path.join(B.THU_MUC_MODEL, "det_int8_khung.onnx"),
                  [blob_khung(cv2.imread(k), CO_DO) for k in khung] + [blob_do(i) for i in list(anh_kho())[::2]],
                  giu_dau_ra=True)
    if "--chi-khung" in sys.argv:
        return
    may = B.BoMay(B.cau_hinh("goc"))

    print("INT8 bộ dò (SCRFD)…")
    luong_tu_int8(det, os.path.join(B.THU_MUC_MODEL, "det_int8.onnx"), [blob_do(i) for i in anh_kho()])
    print("INT8 nhận diện (ArcFace)…")
    luong_tu_int8(rec, os.path.join(B.THU_MUC_MODEL, "rec_int8.onnx"), list(blob_nhan_dien(may)))
    print("FP16…")
    fp16(det, os.path.join(B.THU_MUC_MODEL, "det_fp16.onnx"))
    fp16(rec, os.path.join(B.THU_MUC_MODEL, "rec_fp16.onnx"))

    for f in [det, rec] + sorted(os.path.join(B.THU_MUC_MODEL, x) for x in os.listdir(B.THU_MUC_MODEL)):
        print(f"  {os.path.basename(f):<20} {os.path.getsize(f) / 1e6:6.2f} MB")


if __name__ == "__main__":
    main()
