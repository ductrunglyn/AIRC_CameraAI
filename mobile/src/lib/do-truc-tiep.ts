/**
 * Đo TRỰC TIẾP trên điện thoại, không cần iMac: nguồn hình là camera của máy hoặc
 * camera IP (RTSP) mà điện thoại tự nối. Mô hình đóng sẵn trong app.
 *
 * Đo được: FPS, thời gian xử lý mỗi khung (p50/p95), số mặt mỗi khung, RAM đỉnh của
 * từng cấu hình, và (với camera IP) phát hiện + phục hồi khi camera mất kết nối thật.
 * KHÔNG đo được precision/recall: hình trực tiếp không có đáp án đúng để chấm. Hai chỉ
 * số đó vẫn phải đo trên bộ ảnh thử cố định (Đo bằng bộ ảnh thử).
 *
 * Cách tính giống chế độ "Luồng" của máy chủ đo để hai bên so được: mỗi khung dò mặt
 * trên cả khung rồi tính đặc trưng cho MỌI khuôn mặt (trường hợp nặng nhất).
 */
import { Directory, File, Paths } from 'expo-file-system';

import { giaiGoi, KhungDoc } from '../../modules/khung-hinh';
import { Anh } from './anh';
import { thongTinMay } from './do-kpi';
import { CauHinhMay, napCauHinhMay } from './nhan-dien-truc-tiep';
import { DinhRam } from './ram';
import { bayGio, boHetMoHinh, MoiTruong, motKhung, phanVi } from './suy-luan';

export type KieuNguonDo = 'may' | 'ip';
export type Chup = () => Promise<Uint8Array>;
export type Dung = { co: boolean };

/** Không có khung mới quá ngần này thì coi là mất kết nối (như chế độ luồng cũ). */
export const NGUONG_MAT_MS = 3000;

export type KqCauHinh = {
  ten: string;
  mo_ta: string;
  giay: number;
  so_khung: number;
  fps: number;
  fps_nguon: number;
  xu_ly_p50: number;
  xu_ly_p95: number;
  do_p50: number;
  cho_p95: number;
  mat_tb: number;
  ram_dinh_mb: number | null;
  w: number;
  h: number;
};

export type LanMat = {
  /** giây tính từ lúc bắt đầu theo dõi */
  mat_luc_s: number;
  /** từ khung cuối cùng trước khi mất tới lúc app báo mất */
  phat_hien_s: number;
  /** từ khung cuối cùng trước khi mất tới khung đầu tiên khi có lại; null = chưa có lại */
  mat_hinh_s: number | null;
  /** từ lúc app báo mất tới khung đầu tiên khi có lại */
  co_lai_sau_phat_hien_s: number | null;
  khung_sau_khi_co_lai: number;
};

export type KqTheoDoi = { giay: number; cau_hinh: string; lan_mat: LanMat[]; khung_xu_ly: number; chay_tiep: boolean };

export class DaDung extends Error {
  constructor() { super('Đã dừng'); }
}

const ngu = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function docKhung(chup: Chup): Promise<KhungDoc> {
  return giaiGoi(await chup());
}

const anhTu = (k: KhungDoc): Anh => ({ w: k.w, h: k.h, c: 4, d: k.rgba! });

/** Chờ khung MỚI (khác số thứ tự `sau`), tối đa `hetMs`. */
async function khungMoi(chup: Chup, sau: number, hetMs: number, dung: Dung): Promise<KhungDoc | null> {
  const t0 = bayGio();
  while (bayGio() - t0 < hetMs) {
    if (dung.co) throw new DaDung();
    const k = await docKhung(chup);
    if (k.rgba && k.soKhung !== sau && k.msCu <= NGUONG_MAT_MS) return k;
    await ngu(5);
  }
  return null;
}

export async function doMotCauHinh(
  chup: Chup, ch: CauHinhMay, mt: MoiTruong, giay: number, dung: Dung, bao: (s: string) => void,
): Promise<KqCauHinh> {
  bao(`${ch.mo_ta}: nạp mô hình…`);
  await boHetMoHinh(); // nạp riêng từng cấu hình để đo được RAM của riêng nó
  await napCauHinhMay(ch, mt);

  // Làm nóng 3 khung, không tính.
  let sau = -1;
  for (let i = 0; i < 3; i++) {
    const k = await khungMoi(chup, sau, 10000, dung);
    if (!k) throw new Error('Không có hình từ nguồn. Kiểm tra camera rồi thử lại.');
    sau = k.soKhung;
    await motKhung(anhTu(k), ch, mt);
  }

  const ram = new DinhRam();
  const xl: number[] = [];
  const doMs: number[] = [];
  const cho: number[] = [];
  let mat = 0;
  let w = 0;
  let h = 0;
  const t0 = bayGio();
  const nguon0 = sau;
  let nguonCuoi = sau;
  while (bayGio() - t0 < giay * 1000) {
    const ta = bayGio();
    const k = await khungMoi(chup, sau, 5000, dung);
    if (!k) continue; // mất hình giữa chừng: thời gian vẫn tính, FPS sẽ thấp
    cho.push(bayGio() - ta);
    sau = k.soKhung;
    nguonCuoi = k.soKhung;
    w = k.w; h = k.h;
    const r = await motKhung(anhTu(k), ch, mt);
    xl.push(r.ms);
    doMs.push(r.msDo);
    mat += r.mat.length;
    ram.lay();
    if (xl.length % 5 === 0) {
      bao(`${ch.mo_ta}: ${((bayGio() - t0) / 1000).toFixed(0)}/${giay} s · ${xl.length} khung · ${(xl.length / ((bayGio() - t0) / 1000)).toFixed(1)} FPS`);
    }
  }
  const dai = (bayGio() - t0) / 1000;
  return {
    ten: ch.ten, mo_ta: ch.mo_ta, giay: +dai.toFixed(1), so_khung: xl.length,
    fps: +(xl.length / dai).toFixed(2),
    fps_nguon: +((nguonCuoi - nguon0) / dai).toFixed(1),
    xu_ly_p50: +phanVi(xl, 0.5).toFixed(1), xu_ly_p95: +phanVi(xl, 0.95).toFixed(1),
    do_p50: +phanVi(doMs, 0.5).toFixed(1),
    cho_p95: +phanVi(cho, 0.95).toFixed(1),
    mat_tb: xl.length ? +(mat / xl.length).toFixed(2) : 0,
    ram_dinh_mb: ram.ket(), w, h,
  };
}

/**
 * Theo dõi mất kết nối với camera IP THẬT: người đo rút nguồn hoặc cáp mạng của camera
 * rồi cắm lại trong lúc theo dõi. Mốc "mất" là khung cuối cùng nhận được (native ghi giờ
 * từng khung), nên thời gian phát hiện không phụ thuộc người đo bấm giờ.
 */
export async function theoDoiMat(
  chup: Chup, ch: CauHinhMay, mt: MoiTruong, giay: number, dung: Dung, bao: (s: string) => void,
): Promise<KqTheoDoi> {
  await boHetMoHinh();
  await napCauHinhMay(ch, mt);
  const lan: LanMat[] = [];
  let dangMat: { cuoi: number; phatHien: number } | null = null;
  let sau = -1;
  let xuLy = 0;
  let chayTiep = true;
  let lanBao = 0;
  const t0 = bayGio();
  while (bayGio() - t0 < giay * 1000) {
    if (dung.co) throw new DaDung();
    const nay = bayGio();
    const k = await docKhung(chup);
    const cuoi = k.msCu >= 0 ? nay - k.msCu : null; // lúc native nhận khung cuối
    if (!dangMat && cuoi !== null && sau >= 0 && k.msCu > NGUONG_MAT_MS) {
      dangMat = { cuoi, phatHien: nay };
      lan.push({ mat_luc_s: +((cuoi - t0) / 1000).toFixed(1), phat_hien_s: +((nay - cuoi) / 1000).toFixed(1), mat_hinh_s: null, co_lai_sau_phat_hien_s: null, khung_sau_khi_co_lai: 0 });
      bao(`Mất hình lúc ${((cuoi - t0) / 1000).toFixed(0)} s — app đã phát hiện, đang chờ camera có lại…`);
    }
    if (k.rgba && k.soKhung !== sau && k.msCu <= NGUONG_MAT_MS) {
      if (dangMat && cuoi !== null) {
        const l = lan[lan.length - 1];
        l.mat_hinh_s = +((cuoi - dangMat.cuoi) / 1000).toFixed(1);
        l.co_lai_sau_phat_hien_s = +((cuoi - dangMat.phatHien) / 1000).toFixed(1);
        dangMat = null;
        bao(`Có hình lại sau ${l.mat_hinh_s} s.`);
      }
      sau = k.soKhung;
      try {
        await motKhung(anhTu(k), ch, mt);
        xuLy++;
        if (lan.length && lan[lan.length - 1].mat_hinh_s !== null) lan[lan.length - 1].khung_sau_khi_co_lai++;
      } catch { chayTiep = false; }
    } else {
      await ngu(30);
    }
    if (!dangMat && bayGio() - lanBao > 1000) {
      lanBao = bayGio();
      bao(`Theo dõi ${((bayGio() - t0) / 1000).toFixed(0)}/${giay} s · ${lan.length} lần mất · rút rồi cắm lại camera để thử`);
    }
  }
  return { giay, cau_hinh: ch.mo_ta, lan_mat: lan, khung_xu_ly: xuLy, chay_tiep: chayTiep };
}

const TEN_NGUON: Record<KieuNguonDo, string> = {
  may: 'camera của điện thoại (CameraX)',
  ip: 'camera IP, điện thoại nối thẳng qua RTSP (không qua iMac)',
};

export function baoCaoMd(
  tenMay: string, mt: MoiTruong, nguon: KieuNguonDo, batDau: Date, kq: KqCauHinh[], td: KqTheoDoi | null,
): string {
  const tb = thongTinMay(tenMay, mt);
  const d = (n: number) => String(n).padStart(2, '0');
  const ngay = `${d(batDau.getDate())}/${d(batDau.getMonth() + 1)}/${batDau.getFullYear()} ${d(batDau.getHours())}:${d(batDau.getMinutes())}`;
  const kt = kq.find((x) => x.w)?.w ? `${kq.find((x) => x.w)!.w}×${kq.find((x) => x.w)!.h}` : '?';
  const goc = kq.find((x) => x.ten === 'goc');
  const L: string[] = [
    `# Đo trực tiếp trên điện thoại — ${ngay}`,
    '',
    `- Thiết bị: **${tb.ten || '(chưa đặt tên)'}** — ${tb.ua}; RAM máy ${tb.ram_gb ?? '?'} GB`,
    `- Môi trường chạy: ${tb.moi_truong}; ONNX Runtime ${tb.ort} trong ứng dụng gốc; ${tb.ung_dung}`,
    `- Nguồn hình: ${TEN_NGUON[nguon]}, khung ${kt}. **Không dùng iMac**: mô hình đóng sẵn trong app, chạy trên điện thoại.`,
    '- Mỗi khung: dò mặt trên cả khung, căn chỉnh và tính đặc trưng cho MỌI khuôn mặt (trường hợp nặng nhất), như chế độ luồng của máy chủ đo.',
    '- FPS = số khung xử lý xong / thời gian đo; khung kế tiếp được lấy trước trong lúc xử lý. FPS nguồn = số khung camera gửi tới mỗi giây.',
    '- RAM: RAM tiến trình app (VmRSS) đỉnh trong lúc đo; mỗi cấu hình được nạp riêng.',
    '- Hình trực tiếp không có đáp án đúng nên **không có precision/recall** ở đây; hai chỉ số đó đo trên bộ ảnh thử.',
    '- **Đọc FPS cùng cột Mặt/khung**: số mặt trước camera thay đổi giữa các cấu hình (đo nối tiếp, không cùng khung), và dò 320 bỏ sót mặt nhỏ.',
    '',
    '| Cấu hình | Thời gian (s) | Khung | FPS | FPS nguồn | Xử lý p50 (ms) | Xử lý p95 (ms) | Dò mặt p50 (ms) | Chờ khung p95 (ms) | Mặt/khung | RAM đỉnh (MB) |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...kq.map((c) => `| ${c.mo_ta} | ${c.giay} | ${c.so_khung} | ${c.fps} | ${c.fps_nguon} | ${c.xu_ly_p50} | ${c.xu_ly_p95} | ${c.do_p50} | ${c.cho_p95} | ${c.mat_tb} | ${c.ram_dinh_mb ?? '—'} |`),
  ];
  if (goc && kq.length > 1) {
    const pt = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${(((a - b) / b) * 100).toFixed(1)}%` : '—');
    L.push('', 'So với cấu hình gốc trên cùng điện thoại:', '', '| Cấu hình | FPS thay đổi | Xử lý p95 thay đổi |', '|---|---|---|');
    for (const c of kq) if (c !== goc) L.push(`| ${c.mo_ta} | ${pt(c.fps, goc.fps)} | ${pt(c.xu_ly_p95, goc.xu_ly_p95)} |`);
  }
  if (td) {
    L.push('', `## Mất kết nối camera thật (theo dõi ${td.giay} s, cấu hình ${td.cau_hinh})`, '',
      `App coi là mất khi quá ${NGUONG_MAT_MS / 1000} s không có khung mới. Mốc mất = khung cuối cùng nhận được trước khi mất. ExoPlayer tự mở lại luồng mỗi 1,5 s khi lỗi. Thời gian có hình lại gồm cả thời gian camera khởi động lại (nếu rút nguồn).`, '');
    if (!td.lan_mat.length) {
      L.push('Không có lần mất kết nối nào trong lúc theo dõi.');
    } else {
      L.push('| Lần | Mất lúc (s) | Phát hiện sau (s) | Mất hình (s) | Có hình lại sau khi phát hiện (s) | Khung xử lý sau khi có lại |', '|---|---|---|---|---|---|');
      td.lan_mat.forEach((l, i) => L.push(`| ${i + 1} | ${l.mat_luc_s} | ${l.phat_hien_s} | ${l.mat_hinh_s ?? 'chưa có lại'} | ${l.co_lai_sau_phat_hien_s ?? '—'} | ${l.khung_sau_khi_co_lai} |`));
    }
    L.push('', `App chạy tiếp suốt lúc theo dõi: **${td.chay_tiep ? 'có' : 'KHÔNG'}** (${td.khung_xu_ly} khung đã xử lý).`);
  }
  return L.join('\n') + '\n';
}

/** Lưu báo cáo vào thư mục tài liệu của app; trả về tên tệp. */
export function luuBaoCao(md: string, batDau: Date): string {
  const d = (n: number) => String(n).padStart(2, '0');
  const ten = `truc-tiep-${batDau.getFullYear()}${d(batDau.getMonth() + 1)}${d(batDau.getDate())}-${d(batDau.getHours())}${d(batDau.getMinutes())}${d(batDau.getSeconds())}.md`;
  const thuMuc = new Directory(Paths.document, 'ket-qua');
  thuMuc.create({ intermediates: true, idempotent: true });
  const f = new File(thuMuc, ten);
  f.create({ intermediates: true, overwrite: true });
  f.writeSync(md);
  return ten;
}
