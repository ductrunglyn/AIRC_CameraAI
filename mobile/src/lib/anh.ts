/**
 * Xử lý ảnh: viết lại ĐÚNG các bước của modules/multi_task/face_engine.py và
 * scripts/kpi/bo_thu.py (độn viền, thu nhỏ, căn chỉnh), chép từ trang đo
 * scripts/kpi/do-tren-dien-thoai.html — bản JS đó đã được đối chiếu với Python
 * (kiem-trang-dien-thoai.py: 362/363 ảnh khớp). Giữ nguyên số học để kết quả
 * trên app so được với iMac và với trang trình duyệt.
 *
 * Khác trang web duy nhất ở chỗ ảnh nguồn có thể là RGBA (c = 4, Skia giải mã ra)
 * hoặc RGB (c = 3): mọi hàm đọc theo số kênh `c` để khỏi phải chép lại cả khung
 * 1280×720 sang RGB — trên Hermes việc chép đó tốn hàng chục ms mỗi khung.
 */
import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';

export type Anh = { w: number; h: number; c: 3 | 4; d: Uint8Array };

/** JPEG/PNG → điểm ảnh RGBA 8 bit, không nhân alpha. Giải mã bằng mã gốc của Skia. */
export function giaiMaAnh(bytes: Uint8Array): Anh {
  const data = Skia.Data.fromBytes(bytes);
  const img = Skia.Image.MakeImageFromEncoded(data);
  if (!img) throw new Error('Không giải mã được ảnh');
  const w = img.width();
  const h = img.height();
  const px = img.readPixels(0, 0, {
    width: w,
    height: h,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });
  img.dispose?.();
  data.dispose?.();
  if (!px || !(px instanceof Uint8Array)) throw new Error('Không đọc được điểm ảnh');
  return { w, h, c: 4, d: px };
}

/** cv2.copyMakeBorder(..., BORDER_REPLICATE). Ra ảnh RGB. */
export function donVien(img: Anh, v: number): Anh {
  const W = img.w + 2 * v;
  const H = img.h + 2 * v;
  const d = new Uint8Array(W * H * 3);
  const s = img.d;
  const c = img.c;
  for (let y = 0; y < H; y++) {
    const sy = Math.min(img.h - 1, Math.max(0, y - v));
    for (let x = 0; x < W; x++) {
      const sx = Math.min(img.w - 1, Math.max(0, x - v));
      const a = (sy * img.w + sx) * c;
      const b = (y * W + x) * 3;
      d[b] = s[a];
      d[b + 1] = s[a + 1];
      d[b + 2] = s[a + 2];
    }
  }
  return { w: W, h: H, c: 3, d };
}

/** cv2.resize INTER_LINEAR cho ảnh 8 bit: toạ độ tâm điểm ảnh, hệ số điểm cố định 11 bit. Ra RGB. */
export function thuNho(img: Anh, nw: number, nh: number): Anh {
  const { w, h, d, c } = img;
  const out = new Uint8Array(nw * nh * 3);
  const sx = w / nw;
  const sy = h / nh;
  const xi = new Int32Array(nw);
  const xa = new Int32Array(nw);
  for (let x = 0; x < nw; x++) {
    const f = (x + 0.5) * sx - 0.5;
    let i = Math.floor(f);
    let a = f - i;
    if (i < 0) { i = 0; a = 0; }
    if (i >= w - 1) { i = w - 1; a = 0; }
    xi[x] = i;
    xa[x] = Math.round(a * 2048);
  }
  const hang0 = new Int32Array(nw * 3);
  const hang1 = new Int32Array(nw * 3);
  const ngang = (y: number, dich: Int32Array) => {
    const goc = y * w * c;
    for (let x = 0; x < nw; x++) {
      const i0 = goc + xi[x] * c;
      const i1 = goc + Math.min(xi[x] + 1, w - 1) * c;
      const a1 = xa[x];
      const a0 = 2048 - a1;
      dich[x * 3] = d[i0] * a0 + d[i1] * a1;
      dich[x * 3 + 1] = d[i0 + 1] * a0 + d[i1 + 1] * a1;
      dich[x * 3 + 2] = d[i0 + 2] * a0 + d[i1 + 2] * a1;
    }
  };
  for (let y = 0; y < nh; y++) {
    const f = (y + 0.5) * sy - 0.5;
    let i = Math.floor(f);
    let b = f - i;
    if (i < 0) { i = 0; b = 0; }
    if (i >= h - 1) { i = h - 1; b = 0; }
    const b1 = Math.round(b * 2048);
    const b0 = 2048 - b1;
    ngang(i, hang0);
    ngang(Math.min(i + 1, h - 1), hang1);
    const o = y * nw * 3;
    for (let k = 0; k < nw * 3; k++) {
      const v = (hang0[k] * b0 + hang1[k] * b1 + 2097152) / 4194304;
      out[o + k] = Math.min(255, Math.max(0, Math.floor(v)));
    }
  }
  return { w: nw, h: nh, c: 3, d: out };
}

/** FaceDetector.detect: giữ tỉ lệ, đặt góc trên trái, độn đen; blob (x-127.5)/128, RGB, NCHW. */
export function blobDo(img: Anh, S: number): { blob: Float32Array; scale: number } {
  const ratio = img.h / img.w;
  let nw: number;
  let nh: number;
  if (ratio > 1) { nh = S; nw = Math.trunc(S / ratio); } else { nw = S; nh = Math.trunc(S * ratio); }
  const scale = nh / img.h;
  const r = thuNho(img, nw, nh);
  const blob = new Float32Array(3 * S * S).fill((0 - 127.5) / 128);
  const kenh = S * S;
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const a = (y * nw + x) * 3;
      const b = y * S + x;
      blob[b] = (r.d[a] - 127.5) / 128;
      blob[kenh + b] = (r.d[a + 1] - 127.5) / 128;
      blob[2 * kenh + b] = (r.d[a + 2] - 127.5) / 128;
    }
  }
  return { blob, scale };
}

export type Mat = { box: number[]; kps: number[][]; s: number };

const DET_THRESH = 0.5;
const NMS_THRESH = 0.4;
const BUOC = [8, 16, 32];

/** Giải mã đầu ra SCRFD (3 tầng × điểm/hộp/mốc) + NMS, như FaceDetector.detect. */
export function giaiMa(outs: Float32Array[], S: number, scale: number): Mat[] {
  const ung: Mat[] = [];
  for (let idx = 0; idx < 3; idx++) {
    const st = BUOC[idx];
    const fw = Math.floor(S / st);
    const sc = outs[idx];
    const bb = outs[idx + 3];
    const kp = outs[idx + 6];
    for (let k = 0; k < sc.length; k++) {
      if (sc[k] < DET_THRESH) continue;
      const o = Math.floor(k / 2);
      const cx = (o % fw) * st;
      const cy = Math.floor(o / fw) * st;
      const box = [
        (cx - bb[k * 4] * st) / scale, (cy - bb[k * 4 + 1] * st) / scale,
        (cx + bb[k * 4 + 2] * st) / scale, (cy + bb[k * 4 + 3] * st) / scale,
      ];
      const kps: number[][] = [];
      for (let j = 0; j < 5; j++) {
        kps.push([(cx + kp[k * 10 + 2 * j] * st) / scale, (cy + kp[k * 10 + 2 * j + 1] * st) / scale]);
      }
      ung.push({ box, kps, s: sc[k] });
    }
  }
  ung.sort((a, b) => b.s - a.s);
  const giu: Mat[] = [];
  const bo = new Uint8Array(ung.length);
  const dt = (b: number[]) => (b[2] - b[0] + 1) * (b[3] - b[1] + 1);
  for (let i = 0; i < ung.length; i++) {
    if (bo[i]) continue;
    giu.push(ung[i]);
    const a = ung[i].box;
    for (let j = i + 1; j < ung.length; j++) {
      if (bo[j]) continue;
      const b = ung[j].box;
      const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + 1);
      const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + 1);
      const ovr = (w * h) / (dt(a) + dt(b) - w * h);
      if (ovr > NMS_THRESH) bo[j] = 1;
    }
  }
  return giu.map((g) => ({ box: g.box.map(Math.trunc), kps: g.kps, s: g.s }));
}

// _umeyama 2 chiều không phản xạ = nghiệm bình phương tối thiểu dạng số phức.
const ARCFACE_DST = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];

export function maTranCanChinh(kps: number[][]): number[] | null {
  let smx = 0, smy = 0, dmx = 0, dmy = 0;
  for (let i = 0; i < 5; i++) { smx += kps[i][0]; smy += kps[i][1]; dmx += ARCFACE_DST[i][0]; dmy += ARCFACE_DST[i][1]; }
  smx /= 5; smy /= 5; dmx /= 5; dmy /= 5;
  let num_a = 0, num_b = 0, den = 0;
  for (let i = 0; i < 5; i++) {
    const sx = kps[i][0] - smx, sy = kps[i][1] - smy, dx = ARCFACE_DST[i][0] - dmx, dy = ARCFACE_DST[i][1] - dmy;
    num_a += sx * dx + sy * dy; num_b += sx * dy - sy * dx; den += sx * sx + sy * sy;
  }
  if (den === 0) return null;
  const a = num_a / den, b = num_b / den;
  const f = Math.fround;
  return [f(a), f(-b), f(dmx - (a * smx - b * smy)), f(b), f(a), f(dmy - (b * smx + a * smy))];
}

/** cv2.warpAffine INTER_LINEAR, viền hằng 0: ánh xạ ngược, toạ độ lượng tử 1/32 điểm ảnh, hệ số 15 bit. Ra RGB S×S. */
export function canChinh(img: Anh, M: number[], S: number): Uint8Array {
  const [m0, m1, m2, m3, m4, m5] = M;
  let D = m0 * m4 - m1 * m3;
  D = D !== 0 ? 1 / D : 0;
  const A11 = m4 * D, A22 = m0 * D, A12 = -m1 * D, A21 = -m3 * D;
  const B1 = -A11 * m2 - A12 * m5, B2 = -A21 * m2 - A22 * m5;
  const out = new Uint8Array(S * S * 3);
  const { w, h, d, c: kc } = img;
  const lay = (x: number, y: number, c: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * kc + c]);
  for (let y = 0; y < S; y++) {
    const X0 = Math.round((A12 * y + B1) * 1024), Y0 = Math.round((A22 * y + B2) * 1024);
    for (let x = 0; x < S; x++) {
      const X = (X0 + Math.round(A11 * x * 1024) + 16) >> 5, Y = (Y0 + Math.round(A21 * x * 1024) + 16) >> 5;
      const sx = X >> 5, sy = Y >> 5, fx = X & 31, fy = Y & 31;
      const w00 = (32 - fx) * (32 - fy) * 32, w01 = fx * (32 - fy) * 32, w10 = (32 - fx) * fy * 32, w11 = fx * fy * 32;
      const o = (y * S + x) * 3;
      for (let c = 0; c < 3; c++) {
        const v = lay(sx, sy, c) * w00 + lay(sx + 1, sy, c) * w01 + lay(sx, sy + 1, c) * w10 + lay(sx + 1, sy + 1, c) * w11;
        out[o + c] = Math.min(255, (v + 16384) >> 15);
      }
    }
  }
  return out;
}

/** Chip 112×112 RGB → blob ArcFace (x-127.5)/127.5, NCHW. */
export function blobNhanDien(chip: Uint8Array, b?: Float32Array): Float32Array {
  const K = 112 * 112;
  const out = b ?? new Float32Array(3 * K);
  for (let i = 0; i < K; i++) {
    out[i] = (chip[i * 3] - 127.5) / 127.5;
    out[K + i] = (chip[i * 3 + 1] - 127.5) / 127.5;
    out[2 * K + i] = (chip[i * 3 + 2] - 127.5) / 127.5;
  }
  return out;
}
