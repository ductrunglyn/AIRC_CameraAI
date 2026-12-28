/**
 * Suy luận SCRFD + ArcFace bằng ONNX Runtime gốc (onnxruntime-react-native) ngay
 * trên điện thoại. Các bước khớp BoMay.mot_anh (scripts/kpi/bo_thu.py) và vòng
 * xử lý khung camera của máy AI, như trang đo trình duyệt.
 */
import { InferenceSession, Tensor, env } from 'onnxruntime-react-native';
import { Platform } from 'react-native';

import { Anh, blobDo, blobNhanDien, canChinh, giaiMa, maTranCanChinh, Mat } from './anh';

export type BoTangToc = 'cpu' | 'xnnpack' | 'nnapi' | 'coreml';
export type MoiTruong = { ep: BoTangToc; luong: number };

export const BO_TANG_TOC: { ma: BoTangToc; ten: string; os: ('android' | 'ios')[] }[] = [
  { ma: 'cpu', ten: 'CPU (mặc định của ONNX Runtime)', os: ['android', 'ios'] },
  { ma: 'xnnpack', ten: 'XNNPACK (CPU tối ưu cho ARM)', os: ['android', 'ios'] },
  { ma: 'nnapi', ten: 'NNAPI (bộ tăng tốc của Android)', os: ['android'] },
  { ma: 'coreml', ten: 'Core ML (Neural Engine của iPhone)', os: ['ios'] },
];

export const PHIEN_BAN_ORT = (env.versions as Record<string, string>)['react-native'] ?? '?';

export function moTaMoiTruong(mt: MoiTruong): string {
  const ten = BO_TANG_TOC.find((b) => b.ma === mt.ep)?.ten ?? mt.ep;
  return `ONNX Runtime ${PHIEN_BAN_ORT} trong ứng dụng gốc (React Native, ${Platform.OS}), ${ten}, ${mt.luong} luồng`;
}

const PHIEN = new Map<string, InferenceSession>();
const khoa = (id: string, mt: MoiTruong) => `${id}|${mt.ep}|${mt.luong}`;

export async function napMoHinh(id: string, bytes: () => Promise<Uint8Array>, mt: MoiTruong): Promise<InferenceSession> {
  const k = khoa(id, mt);
  const co = PHIEN.get(k);
  if (co) return co;
  const ep: InferenceSession.ExecutionProviderConfig[] =
    mt.ep === 'cpu' ? ['cpu'] : mt.ep === 'xnnpack' ? [{ name: 'xnnpack' }, 'cpu'] : [mt.ep, 'cpu'];
  const s = await InferenceSession.create(await bytes(), {
    executionProviders: ep,
    graphOptimizationLevel: 'all',
    intraOpNumThreads: mt.luong,
  });
  PHIEN.set(k, s);
  return s;
}

export function phien(id: string, mt: MoiTruong): InferenceSession {
  const s = PHIEN.get(khoa(id, mt));
  if (!s) throw new Error('Chưa nạp mô hình ' + id);
  return s;
}

/** Giải phóng mọi mô hình đang nạp (để đo RAM của từng cấu hình riêng). */
export async function boHetMoHinh(): Promise<void> {
  const ds = [...PHIEN.values()];
  PHIEN.clear();
  for (const s of ds) {
    try { await s.release(); } catch { /* bỏ qua */ }
  }
}

export const bayGio = () => performance.now();

export type CauHinhChay = { det: string; rec: string; det_size: number };

async function doMat(img: Anh, ch: CauHinhChay, mt: MoiTruong): Promise<Mat[]> {
  const det = phien(ch.det, mt);
  const S = ch.det_size;
  const { blob, scale } = blobDo(img, S);
  const kq = await det.run({ [det.inputNames[0]]: new Tensor('float32', blob, [1, 3, S, S]) });
  return giaiMa(det.outputNames.map((n) => kq[n].data as Float32Array), S, scale);
}

async function dacTrung(img: Anh, g: Mat, ch: CauHinhChay, mt: MoiTruong, b: Float32Array): Promise<Float32Array | null> {
  const M = maTranCanChinh(g.kps);
  if (!M) return null;
  const rec = phien(ch.rec, mt);
  blobNhanDien(canChinh(img, M, 112), b);
  const r = await rec.run({ [rec.inputNames[0]]: new Tensor('float32', b, [1, 3, 112, 112]) });
  const f = r[rec.outputNames[0]].data as Float32Array;
  let n = 0;
  for (let i = 0; i < f.length; i++) n += f[i] * f[i];
  n = Math.sqrt(n) + 1e-10;
  const e = new Float32Array(f.length);
  for (let i = 0; i < f.length; i++) e[i] = f[i] / n;
  return e;
}

/** Một ảnh thử (đã độn viền): mặt lớn nhất → đặc trưng. Như BoMay.mot_anh. */
export async function motAnh(pad: Anh, ch: CauHinhChay, mt: MoiTruong): Promise<{ e: Float32Array | null; msDo: number; msNd: number }> {
  const t0 = bayGio();
  const ds = await doMat(pad, ch, mt);
  const t1 = bayGio();
  if (!ds.length) return { e: null, msDo: t1 - t0, msNd: 0 };
  let lon = ds[0];
  let dtLon = -1;
  for (const g of ds) {
    const a = (g.box[2] - g.box[0]) * (g.box[3] - g.box[1]);
    if (a > dtLon) { dtLon = a; lon = g; }
  }
  const t2 = bayGio();
  const e = await dacTrung(pad, lon, ch, mt, new Float32Array(3 * 112 * 112));
  const t3 = bayGio();
  if (!e) return { e: null, msDo: t1 - t0, msNd: 0 };
  return { e, msDo: t1 - t0, msNd: t3 - t2 };
}

/**
 * Một khung camera: dò trên cả khung (không độn viền), căn chỉnh + tính đặc trưng
 * cho MỌI mặt — như máy AI làm với khung camera (trường hợp nặng nhất).
 */
export async function motKhung(
  img: Anh, ch: CauHinhChay, mt: MoiTruong, minMatPx = 0,
): Promise<{ ms: number; msDo: number; mat: { m: Mat; e: Float32Array | null }[] }> {
  const t0 = bayGio();
  const ds = await doMat(img, ch, mt);
  const t1 = bayGio();
  const b = new Float32Array(3 * 112 * 112);
  const mat: { m: Mat; e: Float32Array | null }[] = [];
  for (const g of ds) {
    const rong = g.box[2] - g.box[0];
    mat.push({ m: g, e: rong >= minMatPx ? await dacTrung(img, g, ch, mt, b) : null });
  }
  return { ms: bayGio() - t0, msDo: t1 - t0, mat };
}

export function phanVi(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.round(q * (s.length - 1)))] : 0;
}

export type Tam = [string, Float32Array][];

/** Tâm (trung bình chuẩn hoá) của mỗi nhóm có đủ mẫu, như bo_thu.py. */
export function dungTam(dsVector: [string, Float32Array][], mauToiThieu: number): Tam {
  const theoNhom = new Map<string, Float32Array[]>();
  for (const [nhom, e] of dsVector) {
    if (!theoNhom.has(nhom)) theoNhom.set(nhom, []);
    theoNhom.get(nhom)!.push(e);
  }
  const tam: Tam = [];
  for (const nhom of [...theoNhom.keys()].sort()) {
    const vs = theoNhom.get(nhom)!;
    if (vs.length < mauToiThieu) continue;
    const c = new Float32Array(vs[0].length);
    for (const v of vs) for (let i = 0; i < c.length; i++) c[i] += v[i];
    let n = 0;
    for (let i = 0; i < c.length; i++) { c[i] /= vs.length; n += c[i] * c[i]; }
    n = Math.sqrt(n) + 1e-10;
    for (let i = 0; i < c.length; i++) c[i] /= n;
    tam.push([nhom, c]);
  }
  return tam;
}

/** Khớp với tâm gần nhất: phải vượt ngưỡng VÀ cách người thứ hai đủ xa. */
export function soKhop(tam: Tam, e: Float32Array, nguong: number, cachBiet: number): [string | null, number] {
  let nhat = -2, nhi = -1;
  let ai: string | null = null;
  for (const [nhom, c] of tam) {
    let s = 0;
    for (let i = 0; i < c.length; i++) s += c[i] * e[i];
    if (s > nhat) { nhi = nhat; nhat = s; ai = nhom; } else if (s > nhi) { nhi = s; }
  }
  if (tam.length < 2) nhi = -1;
  if (ai === null || nhat < nguong || nhat - nhi < cachBiet) return [null, nhat];
  return [ai, nhat];
}
