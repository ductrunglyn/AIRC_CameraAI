/**
 * Nhận diện trực tiếp trên điện thoại cho tab Camera: mô hình gốc đóng gói trong
 * app, kho tâm đặc trưng tải từ hệ thống sau khi đăng nhập (chỉ giữ trong bộ nhớ,
 * không ghi ra đĩa), khung SẠCH xin từ backend.
 */
import { Asset } from 'expo-asset';
import { fetch as fetchGoc } from 'expo/fetch';
import { File } from 'expo-file-system';
import { AlphaType, ColorType, SkImage, Skia } from '@shopify/react-native-skia';

import { Anh } from './anh';
import { lay, tieuDeXacThuc, urlHeThong } from './he-thong';
import { MoiTruong, napMoHinh, Tam } from './suy-luan';

export const MO_HINH_GOC = { det: 'app_det_500m', rec: 'app_w600k_mbf' };
const DET_INT8 = 'app_det_500m_int8';
// Như máy AI: mặt hẹp hơn 50 px thì chỉ dò, không nhận diện (min_face_px).
export const MIN_MAT_PX = 50;

/* eslint-disable @typescript-eslint/no-require-imports */
const TEP = {
  [MO_HINH_GOC.det]: require('../../assets/models/det_500m.onnx'),
  [MO_HINH_GOC.rec]: require('../../assets/models/w600k_mbf.onnx'),
  [DET_INT8]: require('../../assets/models/det_500m_int8.onnx'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

async function bytesAsset(id: string): Promise<Uint8Array> {
  const a = Asset.fromModule(TEP[id]);
  await a.downloadAsync();
  if (!a.localUri) throw new Error('Không mở được mô hình ' + id);
  return new File(a.localUri).bytes();
}

export async function napMoHinhGoc(mt: MoiTruong): Promise<void> {
  await napMoHinh(MO_HINH_GOC.det, () => bytesAsset(MO_HINH_GOC.det), mt);
  await napMoHinh(MO_HINH_GOC.rec, () => bytesAsset(MO_HINH_GOC.rec), mt);
}

/** Dò 320 và INT8 bản cũ bị bỏ ngày 28/12/2026: trên khung camera thật, dò 320 mất gần hết
 *  mặt nhỏ hơn 50 px, còn INT8 cũ (hiệu chỉnh bằng ảnh mặt cắt sẵn) không thấy mặt nào.
 *
 *  Ba cấu hình đo trên điện thoại, cùng tên với máy chủ đo (scripts/kpi/do-tren-dien-thoai.py)
 *  để số đo trực tiếp so được với số đo bằng bộ ảnh thử. Mô hình đều đóng sẵn trong app. */
export type CauHinhMay = { ten: string; mo_ta: string; det: string; rec: string; det_size: number };
export const CAU_HINH_MAY: CauHinhMay[] = [
  { ten: 'goc', mo_ta: 'Gốc: FP32, dò mặt 480', det: MO_HINH_GOC.det, rec: MO_HINH_GOC.rec, det_size: 480 },
  { ten: 'do384', mo_ta: 'Giảm độ phân giải dò mặt 480 → 384', det: MO_HINH_GOC.det, rec: MO_HINH_GOC.rec, det_size: 384 },
  { ten: 'int8k_do_384', mo_ta: 'INT8 bộ dò (hiệu chỉnh khung thật) + dò mặt 384, nhận diện FP32', det: DET_INT8, rec: MO_HINH_GOC.rec, det_size: 384 },
];

export async function napCauHinhMay(ch: CauHinhMay, mt: MoiTruong): Promise<void> {
  await napMoHinh(ch.det, () => bytesAsset(ch.det), mt);
  await napMoHinh(ch.rec, () => bytesAsset(ch.rec), mt);
}

export type Kho = { tam: Tam; nguong: number; cachBiet: number };

function b64(s: string): Uint8Array {
  const bang = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const g = new Uint8Array(256);
  for (let i = 0; i < 64; i++) g[bang.charCodeAt(i)] = i;
  const sach = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((sach.length * 3) / 4));
  let o = 0;
  for (let i = 0; i + 3 < sach.length + 3; i += 4) {
    const n = (g[sach.charCodeAt(i)] << 18) | (g[sach.charCodeAt(i + 1)] << 12) | (g[sach.charCodeAt(i + 2)] << 6) | g[sach.charCodeAt(i + 3)];
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

export async function taiKho(): Promise<Kho> {
  const r = await lay<{ data: { names: string[]; centroids: string; dim: number; threshold: number; margin: number } }>('/face/mobile-bank');
  const d = r.data;
  const raw = b64(d.centroids);
  const all = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  const tam: Tam = d.names.map((n, i) => [n, all.slice(i * d.dim, (i + 1) * d.dim)]);
  return { tam, nguong: d.threshold, cachBiet: d.margin };
}

/** Một khung sạch: ảnh Skia (để vẽ) + điểm ảnh RGBA (để suy luận). 503 = chưa có khung. */
export async function xinKhung(cameraId: string, hetGioMs = 3000): Promise<{ sk: SkImage; anh: Anh } | { loi: string }> {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), hetGioMs);
  try {
    const r = await fetchGoc(urlHeThong('/cameras/frame?camera_id=' + encodeURIComponent(cameraId)), {
      headers: { ...tieuDeXacThuc(), 'Cache-Control': 'no-store' }, signal: ac.signal,
    });
    if (r.status === 401) return { loi: 'Phiên đăng nhập đã hết' };
    if (r.status === 404) return { loi: 'Hệ thống chưa có API khung sạch: cần khởi động lại backend và máy AI' };
    if (!r.ok) return { loi: `chưa có khung (${r.status})` };
    const bytes = await r.bytes();
    const sk = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(bytes));
    if (!sk) return { loi: 'khung hỏng' };
    const w = sk.width();
    const h = sk.height();
    const px = sk.readPixels(0, 0, { width: w, height: h, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
    if (!px || !(px instanceof Uint8Array)) { sk.dispose?.(); return { loi: 'không đọc được điểm ảnh' }; }
    return { sk, anh: { w, h, c: 4, d: px } };
  } catch {
    return { loi: ac.signal.aborted ? 'hết giờ' : 'mạng' };
  } finally {
    clearTimeout(tm);
  }
}
