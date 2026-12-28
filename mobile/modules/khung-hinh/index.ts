/**
 * Nguồn hình cho AI chạy trên điện thoại (mô-đun native, hiện chỉ có Android):
 *  - KhungRtsp: điện thoại nối thẳng camera IP qua RTSP (ExoPlayer);
 *  - KhungCameraMay: camera của chính điện thoại (CameraX).
 * Cả hai có hàm chup(maxCanh) trên ref, trả khung RGBA để chạy ONNX Runtime.
 */
import { requireNativeView } from 'expo';
import type { ComponentType, Ref } from 'react';
import { Platform, type ViewProps } from 'react-native';

export type TrangThai = {
  loai: 'san_sang' | 'dang_tai' | 'loi' | 'kich_thuoc' | string;
  ghi_chu: string;
  w: number;
  h: number;
  so_khung: number;
  so_lan_mo?: number;
};

export type NguonRef = { chup(maxCanh: number): Promise<Uint8Array> };

type ChungProps = ViewProps & { ref?: Ref<NguonRef>; onTrangThai?: (e: { nativeEvent: TrangThai }) => void };
export type RtspProps = ChungProps & { url: string | null; tcp?: boolean };
export type CameraMayProps = ChungProps & { matTruoc?: boolean };

export const HO_TRO = Platform.OS === 'android';

export const KhungRtsp: ComponentType<RtspProps> | null = HO_TRO ? requireNativeView('KhungHinh', 'RtspView') : null;
export const KhungCameraMay: ComponentType<CameraMayProps> | null = HO_TRO ? requireNativeView('KhungHinh', 'CameraMayView') : null;

export type KhungDoc = {
  w: number;
  h: number;
  /** Số khung nguồn đã nhận (camera/luồng), không phải số khung đã xử lý. */
  soKhung: number;
  /** Bao nhiêu ms kể từ khung nguồn gần nhất; -1 = chưa có khung nào. */
  msCu: number;
  /** RGBA; null khi chưa có hình. */
  rgba: Uint8Array | null;
};

/** Tách gói byte từ native: 16 byte đầu (int32 LE) rồi tới điểm ảnh RGBA. */
export function giaiGoi(b: Uint8Array): KhungDoc {
  const dv = new DataView(b.buffer, b.byteOffset, 16);
  const w = dv.getInt32(0, true);
  const h = dv.getInt32(4, true);
  return {
    w, h,
    soKhung: dv.getInt32(8, true),
    msCu: dv.getInt32(12, true),
    rgba: w > 0 ? b.subarray(16, 16 + w * h * 4) : null,
  };
}
