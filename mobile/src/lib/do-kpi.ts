/**
 * Ba chế độ đo KPI, chép đúng luồng của trang trình duyệt (do-tren-dien-thoai.html)
 * để số của app so được với các lần đo trước:
 *   nhanh   — p50/p95 trên ảnh thử;
 *   day_du  — thêm dựng kho + nhận diện → precision/recall (máy chủ chấm);
 *   luong   — FPS trên khung đầy đủ + thử mất kết nối.
 * Khác trang web: có RAM thật của tiến trình (Android), và ở chế độ luồng mỗi cấu
 * hình được nạp RIÊNG để RAM đỉnh đo được là của đúng cấu hình đó.
 */
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { Anh, donVien, giaiMaAnh } from './anh';
import { BoThu, CauHinh, MayChuDo } from './may-chu-do';
import { DinhRam, docRam } from './ram';
import {
  bayGio, boHetMoHinh, dungTam, moTaMoiTruong, MoiTruong, motAnh, motKhung, napMoHinh, PHIEN_BAN_ORT, phanVi, soKhop,
} from './suy-luan';

export type CheDo = 'nhanh' | 'day_du' | 'luong';
export type KieuMat = 'gia_lap' | 'that' | 'khong';

export type BaoCao = {
  ghi: (s: string) => void;
  trangThai: (s: string) => void;
  tienDo: (xong: number, tong: number) => void;
  dung: { co: boolean };
};

export type TuyChonLuong = { giayFps: number; kieuMat: KieuMat; giayMat: number };

const MAT_SAU_MS = 3000;
const LOI_LIEN_TIEP = 3;
const HET_GIO_TAI_MS = 1500;
const QUY_TAC_MAT = `không có khung mới quá ${MAT_SAU_MS / 1000} s hoặc ${LOI_LIEN_TIEP} lần tải lỗi liên tiếp (mỗi lần chờ tối đa ${HET_GIO_TAI_MS / 1000} s)`;
const ngu = (ms: number) => new Promise((r) => setTimeout(r, ms));

class DaDung extends Error {
  constructor() { super('Đã dừng'); }
}
const kiemDung = (bc: BaoCao) => { if (bc.dung.co) throw new DaDung(); };

export function thongTinMay(ten: string, mt: MoiTruong) {
  const ram = docRam();
  return {
    ten,
    ua: `${Device.manufacturer ?? ''} ${Device.modelName ?? ''}; ${Device.osName ?? Platform.OS} ${Device.osVersion ?? ''}`.trim(),
    nhan_cpu: null,
    ram_gb: Device.totalMemory ? +(Device.totalMemory / 1e9).toFixed(1) : null,
    ort: PHIEN_BAN_ORT,
    luong: mt.luong,
    ep: mt.ep,
    moi_truong: moTaMoiTruong(mt),
    ung_dung: `AI Camera ${Application.nativeApplicationVersion ?? '?'} (${Application.nativeBuildVersion ?? '?'})`,
    ram_tien_trinh_mb: ram?.dang_dung_mb ?? null,
  };
}

async function napCauHinh(mc: MayChuDo, bt: BoThu, dsCh: CauHinh[], mt: MoiTruong, bc: BaoCao) {
  for (const id of [...new Set(dsCh.flatMap((c) => [c.det, c.rec]))]) {
    const t = bayGio();
    await napMoHinh(id, () => mc.bytes('/m/' + encodeURIComponent(id)), mt);
    bc.ghi(`mô hình ${id}: ${((bt.mo_hinh[id]?.bytes ?? 0) / 1e6).toFixed(2)} MB, dựng trong ${((bayGio() - t) / 1000).toFixed(1)} s`);
  }
}

export async function chayDo(
  mc: MayChuDo, bt: BoThu, ten: string, chon: string[], cheDo: CheDo, mt: MoiTruong, tl: TuyChonLuong, bc: BaoCao,
): Promise<{ tep: string; ketQua: any }> {
  if (!chon.includes('goc')) chon = ['goc', ...chon];   // luôn có mốc gốc để so
  const dsCh = chon.map((t) => bt.cau_hinh.find((c) => c.ten === t)!).filter(Boolean);
  const batDau = new Date().toISOString();
  await boHetMoHinh();

  if (cheDo === 'luong') {
    const gui: any = await chayLuong(mc, bt, ten, dsCh, mt, tl, bc, batDau);
    gui.ket_thuc = new Date().toISOString();
    bc.trangThai('Đang gửi kết quả về máy chủ…');
    const tl2 = await mc.gui('/api/ket-qua-luong', gui);
    return { tep: tl2.tep, ketQua: gui };
  }

  bc.trangThai('Tải và dựng mô hình…');
  await napCauHinh(mc, bt, dsCh, mt, bc);

  type Viec = { loai: 'kho' | 'thu'; url: string; nhom?: string; id?: string; stt?: number };
  const viec: Viec[] = [];
  if (cheDo === 'day_du') for (const k of bt.kho) viec.push({ loai: 'kho', url: k.url, nhom: k.nhom });
  bt.anh_thu.forEach((a) => viec.push({ loai: 'thu', url: a.url, id: a.id, stt: a.stt }));
  bc.tienDo(0, viec.length);

  const docAnh = async (url: string) => giaiMaAnh(await mc.bytes(url));
  const pad = (img: Anh) => donVien(img, Math.trunc(Math.max(img.w, img.h) * 0.5));

  bc.trangThai('Làm nóng…');
  const padNong = pad(await docAnh(viec[0].url));
  for (const ch of dsCh) for (let i = 0; i < 3; i++) await motAnh(padNong, ch, mt);

  type Kq = { kho: [string, Float32Array][]; lat: [string, number, number][]; du_doan: [string, Float32Array | null][]; khong_thay_mat: number };
  const kq: Record<string, Kq> = Object.fromEntries(dsCh.map((c) => [c.ten, { kho: [], lat: [], du_doan: [], khong_thay_mat: 0 }]));
  const ram = new DinhRam();
  let ke: Promise<Anh> | null = docAnh(viec[0].url);
  const tBatDau = bayGio();
  for (let n = 0; n < viec.length; n++) {
    kiemDung(bc);
    const v = viec[n];
    const img = await ke!;
    ke = n + 1 < viec.length ? docAnh(viec[n + 1].url) : null;   // tải trước ảnh kế tiếp
    const p = pad(img);
    // Xoay vòng thứ tự cấu hình theo từng ảnh: máy nóng dần thì cấu hình nào cũng chịu như nhau.
    for (let j = 0; j < dsCh.length; j++) {
      const ch = dsCh[(n + j) % dsCh.length];
      const r = kq[ch.ten];
      const { e, msDo, msNd } = await motAnh(p, ch, mt);
      if (v.loai === 'kho') { if (e) r.kho.push([v.nhom!, e]); continue; }
      if (v.stt! >= bt.lam_nong) r.lat.push([v.id!, +msDo.toFixed(3), +msNd.toFixed(3)]);
      if (!e) r.khong_thay_mat++;
      r.du_doan.push([v.id!, e]);
    }
    if (n % 5 === 0 || n === viec.length - 1) {
      ram.lay();
      bc.tienDo(n + 1, viec.length);
      const conLai = ((bayGio() - tBatDau) / (n + 1)) * (viec.length - n - 1) / 1000;
      bc.trangThai(`${v.loai === 'kho' ? 'Dựng kho' : 'Ảnh thử'} ${n + 1}/${viec.length} · còn khoảng ${Math.ceil(conLai / 60)} phút`);
    }
  }

  // Chỉ gửi mã nhóm ẩn danh và điểm — KHÔNG gửi vector.
  const ramPhien = ram.ket();
  const gui: any = {
    thiet_bi: { ...thongTinMay(ten, mt), ram_dinh_mb: ramPhien },
    che_do: cheDo, bat_dau: batDau, ket_thuc: new Date().toISOString(), cau_hinh: [],
  };
  for (const ch of dsCh) {
    const r = kq[ch.ten];
    let du_doan: any = null;
    let kho_co: string[] | null = null;
    if (cheDo === 'day_du') {
      const tam = dungTam(r.kho, bt.mau_toi_thieu);
      kho_co = tam.map((x) => x[0]);
      du_doan = r.du_doan.map(([id, e]) => {
        if (!e) return [id, null, null];
        const [ai, diem] = soKhop(tam, e, bt.nguong, bt.cach_biet);
        return [id, ai, +diem.toFixed(4)];
      });
    }
    gui.cau_hinh.push({ ten: ch.ten, lat: r.lat, du_doan, kho_co, khong_thay_mat: r.khong_thay_mat, heap_dinh_mb: null });
  }
  bc.trangThai('Đang gửi kết quả về máy chủ…');
  const tl2 = await mc.gui('/api/ket-qua', gui);
  return { tep: tl2.tep, ketQua: gui };
}

// ---------------------------------------------------------------------------
// Chế độ luồng
// ---------------------------------------------------------------------------

async function doLechGio(mc: MayChuDo) {
  let tot: { lech_ms: number; rtt_ms: number } | null = null;
  for (let i = 0; i < 8; i++) {
    const a = bayGio();
    const t = await mc.gio();
    const c = bayGio();
    if (!tot || c - a < tot.rtt_ms) tot = { lech_ms: t - (a + c) / 2, rtt_ms: c - a };
  }
  return tot!;
}

async function doFps(mc: MayChuDo, ch: CauHinh, mt: MoiTruong, giay: number, bc: BaoCao, ram: DinhRam) {
  let sau = -1;
  for (let i = 0; i < 3; i++) {
    const k = await mc.khung(sau, 5000);
    if ('bytes' in k) { sau = k.idx; await motKhung(giaiMaAnh(k.bytes), ch, mt); }
  }
  const xl: number[] = [];
  const cho: number[] = [];
  let mat = 0, loi = 0;
  const t0 = bayGio();
  let ke = mc.khung(sau, 5000);
  while (bayGio() - t0 < giay * 1000) {
    kiemDung(bc);
    const a = bayGio();
    const k = await ke;
    cho.push(+(bayGio() - a).toFixed(2));
    if (!('bytes' in k)) { loi++; ke = mc.khung(sau, 5000); continue; }
    sau = k.idx;
    ke = mc.khung(sau, 5000);                        // tải khung kế tiếp trong lúc xử lý khung này
    const img = giaiMaAnh(k.bytes);                  // giải mã ngoài phần tính giờ, như trang web
    const r = await motKhung(img, ch, mt);
    xl.push(+r.ms.toFixed(2));
    mat += r.mat.length;
    if (xl.length % 10 === 0) {
      ram.lay();
      bc.trangThai(`${ch.mo_ta}: ${xl.length} khung, ${(xl.length / ((bayGio() - t0) / 1000)).toFixed(1)} khung/giây`);
    }
  }
  await ke;
  return {
    ten: ch.ten, giay: (bayGio() - t0) / 1000, xu_ly_ms: xl, cho_ms: cho, mat_tb: xl.length ? mat / xl.length : 0, loi,
    heap_dinh_mb: null, ram_dinh_mb: ram.ket(),
  };
}

async function theoDoi(mc: MayChuDo, ch: CauHinh, mt: MoiTruong, tongGiay: number,
  lichCat: { sau_giay: number; kieu: 'dong' | 'treo'; giay: number }[], ghi: (s: string) => void, bc: BaoCao) {
  let sau = -1, cuoiMoi = bayGio(), loiLT = 0, loiTrongMat = 0;
  let dangMat: { phat_hien: number; phuc_hoi?: number | null; loi_tai?: number } | null = null;
  const lan: { phat_hien: number; phuc_hoi?: number | null; loi_tai?: number }[] = [];
  const t0 = bayGio();
  let iCat = 0, chayTiep = true;
  while (bayGio() - t0 < tongGiay * 1000) {
    kiemDung(bc);
    if (iCat < lichCat.length && bayGio() - t0 >= lichCat[iCat].sau_giay * 1000) {
      const c = lichCat[iCat++];
      await mc.cat(c.kieu, c.giay);
      ghi(`cắt giả lập: ${c.kieu} ${c.giay} s`);
    }
    const k = await mc.khung(sau, HET_GIO_TAI_MS);
    if ('bytes' in k && k.idx !== sau) {
      sau = k.idx;
      try { await motKhung(giaiMaAnh(k.bytes), ch, mt); } catch { chayTiep = false; }
      cuoiMoi = bayGio(); loiLT = 0;
      if (dangMat) {
        dangMat.phuc_hoi = cuoiMoi; dangMat.loi_tai = loiTrongMat; lan.push(dangMat);
        ghi(`có hình lại sau ${((cuoiMoi - dangMat.phat_hien) / 1000).toFixed(1)} s kể từ lúc phát hiện`);
        dangMat = null;
      }
    } else if ('loi' in k) {
      loiLT++; if (dangMat) loiTrongMat++;
      if (k.loi.startsWith('http')) await ngu(300);
    }
    if (!dangMat && (bayGio() - cuoiMoi > MAT_SAU_MS || loiLT >= LOI_LIEN_TIEP)) {
      dangMat = { phat_hien: bayGio() }; loiTrongMat = loiLT; ghi('phát hiện mất kết nối');
    }
  }
  if (dangMat) { dangMat.phuc_hoi = null; dangMat.loi_tai = loiTrongMat; lan.push(dangMat); }
  return { lan, chayTiep };
}

async function chayLuong(mc: MayChuDo, bt: BoThu, ten: string, dsCh: CauHinh[], mt: MoiTruong, tl: TuyChonLuong, bc: BaoCao, batDau: string) {
  if (!bt.luong) throw new Error('Máy chủ đang chạy với --nguon khong: không có luồng khung hình.');
  if (tl.kieuMat === 'that' && bt.luong.nguon !== 'camera') {
    throw new Error('Máy chủ đang phát video, không phải camera thật: chạy lại máy chủ với --nguon camera.');
  }
  const giayFps = Math.max(10, tl.giayFps || 60);
  const giayMat = Math.max(5, Math.min(120, tl.giayMat || 20));
  bc.trangThai('Đo lệch giờ với máy chủ…');
  const lech = await doLechGio(mc);
  bc.ghi(`đồng bộ giờ với máy chủ: vòng nhanh nhất ${lech.rtt_ms.toFixed(0)} ms (sai số ±${(lech.rtt_ms / 2).toFixed(0)} ms)`);
  const soViec = dsCh.length * (1 + (tl.kieuMat === 'khong' ? 0 : 1));
  let xong = 0;
  bc.tienDo(0, soViec);
  const gui: any = {
    thiet_bi: thongTinMay(ten, mt), che_do: 'luong', bat_dau: batDau, lech_gio: lech, quy_tac_mat: QUY_TAC_MAT,
    cau_hinh: [], mat_ket_noi: [],
  };
  for (const ch of dsCh) {
    // Nạp RIÊNG cấu hình này (bỏ mô hình của cấu hình trước) để RAM đỉnh là của nó.
    await boHetMoHinh();
    bc.trangThai(`Nạp ${ch.mo_ta}…`);
    await napCauHinh(mc, bt, [ch], mt, bc);
    const ram = new DinhRam();
    ram.lay();
    bc.trangThai(`Đo FPS: ${ch.mo_ta} (${giayFps} s)…`);
    const r = await doFps(mc, ch, mt, giayFps, bc, ram);
    bc.ghi(`${ch.mo_ta}: ${r.xu_ly_ms.length} khung trong ${r.giay.toFixed(1)} s = ${(r.xu_ly_ms.length / r.giay).toFixed(2)} khung/giây`
      + (r.ram_dinh_mb ? `, RAM đỉnh ${r.ram_dinh_mb} MB` : ''));
    gui.cau_hinh.push(r);
    bc.tienDo(++xong, soViec);
  }
  if (tl.kieuMat !== 'khong') {
    for (const ch of dsCh) {
      await boHetMoHinh();
      await napCauHinh(mc, bt, [ch], mt, bc);
      const lich = tl.kieuMat === 'gia_lap'
        ? [{ sau_giay: 5, kieu: 'dong' as const, giay: giayMat }, { sau_giay: 5 + giayMat + 12, kieu: 'treo' as const, giay: giayMat }]
        : [];
      const tong = tl.kieuMat === 'gia_lap' ? 5 + 2 * (giayMat + 12) : giayMat;
      bc.trangThai(`Thử mất kết nối: ${ch.mo_ta} (${Math.round(tong)} s)${tl.kieuMat === 'that' ? ' — rút rồi cắm lại camera' : ''}…`);
      const tBD = bayGio();
      const { lan, chayTiep } = await theoDoi(mc, ch, mt, tong, lich, (s) => bc.ghi(`${ch.mo_ta}: ${s}`), bc);
      // Ghép mỗi lần mất của máy chủ với lần phát hiện đầu tiên sau nó (đổi giờ máy chủ về giờ máy này).
      const sk = (await mc.suKien()).map((e) => ({ ...e, tp: e.t - lech.lech_ms })).filter((e) => e.tp >= tBD - 1000);
      const mats = sk.filter((e) => e.loai === 'mat');
      mats.forEach((m, i) => {
        const coLai = sk.find((e) => e.loai === 'co_lai' && e.tp >= m.tp);
        const pd = lan.find((l) => l.phat_hien >= m.tp && (!mats[i + 1] || l.phat_hien < mats[i + 1].tp));
        const kieu = m.ghi_chu.includes('treo') ? 'treo' : m.ghi_chu.includes('đóng') || m.ghi_chu.includes('dong') ? 'dong' : 'that';
        gui.mat_ket_noi.push({
          cau_hinh: ch.ten, kieu, ghi_chu: m.ghi_chu,
          mat_ms: coLai ? +(coLai.tp - m.tp).toFixed(0) : null,
          phat_hien_ms: pd ? +(pd.phat_hien - m.tp).toFixed(0) : null,
          phuc_hoi_ms: pd && pd.phuc_hoi && coLai ? +(pd.phuc_hoi - coLai.tp).toFixed(0) : null,
          loi_tai: pd ? pd.loi_tai : null, chay_tiep: chayTiep,
        });
      });
      bc.tienDo(++xong, soViec);
    }
  }
  await boHetMoHinh();
  return gui;
}

export function laDaDung(e: unknown): boolean {
  return e instanceof DaDung;
}

export function tomTat(ketQua: any, bt: BoThu): { dong: string[][]; tieuDe: string[] } {
  const moTa = (t: string) => bt.cau_hinh.find((x) => x.ten === t)?.mo_ta ?? t;
  if (ketQua.che_do === 'luong') {
    return {
      tieuDe: ['Cấu hình', 'FPS', 'p95 (ms)', 'Mặt/khung', 'RAM (MB)'],
      dong: ketQua.cau_hinh.map((c: any) => [
        moTa(c.ten), (c.xu_ly_ms.length / c.giay).toFixed(2), phanVi(c.xu_ly_ms, 0.95).toFixed(1),
        c.mat_tb.toFixed(2), c.ram_dinh_mb ? String(c.ram_dinh_mb) : '—',
      ]),
    };
  }
  const goc = ketQua.cau_hinh.find((c: any) => c.ten === 'goc');
  const tong = (c: any) => c.lat.map((x: any) => x[1] + x[2]);
  const p95 = (c: any) => phanVi(tong(c), 0.95);
  return {
    tieuDe: ['Cấu hình', 'p50 (ms)', 'p95 (ms)', 'p95 so gốc'],
    dong: ketQua.cau_hinh.map((c: any) => {
      const d = goc && c !== goc ? ((p95(c) - p95(goc)) / p95(goc)) * 100 : null;
      return [moTa(c.ten), phanVi(tong(c), 0.5).toFixed(1), p95(c).toFixed(1), d === null ? '—' : `${d > 0 ? '+' : ''}${d.toFixed(1)}%`];
    }),
  };
}
