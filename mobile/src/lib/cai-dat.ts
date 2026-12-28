/**
 * Cài đặt của app, lưu bằng SecureStore (đường dẫn máy chủ đo có mã truy cập,
 * địa chỉ hệ thống). Không lưu mật khẩu đăng nhập.
 */
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type { BoTangToc } from './suy-luan';

export type CaiDat = {
  duongDanDo: string;   // http://ip:8096/?t=MÃ  (máy chủ đo trên iMac)
  heThong: string;      // https://… hoặc http://ip:8081  (backend AI Camera)
  tenMay: string;       // ghi vào kết quả KPI
  ep: BoTangToc;
  luong: number;
  rtsp: string;         // rtsp://… của camera IP (có thể chứa mật khẩu camera: chỉ lưu trong SecureStore)
  rtspTcp: boolean;     // RTP qua TCP: ổn định hơn qua Wi-Fi
};

const MAC_DINH: CaiDat = { duongDanDo: '', heThong: '', tenMay: '', ep: 'cpu', luong: 4, rtsp: '', rtspTcp: true };
const KHOA = 'cai_dat_v1';

let hienTai: CaiDat = MAC_DINH;
let daNap = false;
const nghe = new Set<() => void>();

export async function napCaiDat(): Promise<void> {
  if (daNap) return;
  try {
    const s = await SecureStore.getItemAsync(KHOA);
    if (s) hienTai = { ...MAC_DINH, ...JSON.parse(s) };
  } catch { /* giữ mặc định */ }
  if (Platform.OS !== 'ios' && hienTai.ep === 'coreml') hienTai.ep = 'cpu';
  if (Platform.OS !== 'android' && hienTai.ep === 'nnapi') hienTai.ep = 'cpu';
  daNap = true;
  nghe.forEach((f) => f());
}

export async function luuCaiDat(moi: Partial<CaiDat>): Promise<void> {
  hienTai = { ...hienTai, ...moi };
  nghe.forEach((f) => f());
  await SecureStore.setItemAsync(KHOA, JSON.stringify(hienTai));
}

export function layCaiDat(): CaiDat {
  return hienTai;
}

export function useCaiDat(): CaiDat {
  return useSyncExternalStore(
    (f) => { nghe.add(f); return () => { nghe.delete(f); }; },
    () => hienTai,
  );
}
