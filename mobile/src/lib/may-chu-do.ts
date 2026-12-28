/**
 * Máy chủ đo trên iMac: scripts/kpi/do-tren-dien-thoai.py. App dùng đúng các API
 * mà trang trình duyệt dùng, nên bộ thử, cấu hình, cách chấm và nơi lưu kết quả
 * giữ nguyên: state/bo_thu/ket-qua/dien-thoai-*.md trên iMac.
 *
 * Quyền riêng tư (như trang web): app chỉ nhận mã nhóm ẩn danh của kho khuôn mặt,
 * không nhận tên; chỉ gửi về mã nhóm dự đoán, điểm và thời gian, không gửi vector.
 */

import { fetch as fetchGoc } from 'expo/fetch';

// Dữ liệu nhị phân (mô hình, ảnh, khung) đi qua expo/fetch: đọc byte thẳng ở tầng
// native. fetch mặc định của React Native chuyển Blob qua base64 nên tải một khung
// JPEG ~100 KB mất cả trăm ms (đo 04/12: chờ khung p95 530 ms, FPS bị nghẽn ở đó).

export type CauHinh = {
  ten: string;
  mo_ta: string;
  det_size: number;
  det: string;
  rec: string;
  mac_dinh: boolean;
  ghi_chu: string;
};

export type BoThu = {
  cau_hinh: CauHinh[];
  mo_hinh: Record<string, { bytes: number }>;
  anh_thu: { id: string; url: string; stt: number }[];
  kho: { url: string; nhom: string }[];
  nguong: number;
  cach_biet: number;
  mau_toi_thieu: number;
  lam_nong: number;
  luong: { nguon: 'video' | 'camera'; so_khung: number | null; rong: number; cao: number } | null;
};

export type SuKien = { t: number; loai: 'mat' | 'co_lai'; ghi_chu: string };

/** Tách đường dẫn máy chủ in ra (http://ip:8096/?t=MÃ) thành gốc + mã. */
export function tachDuongDan(s: string): { goc: string; ma: string } | null {
  const m = s.trim().match(/^(https?:\/\/[^/?#\s]+)\/?(?:\?(?:.*&)?t=([^&#\s]+))?/i);
  if (!m || !m[2]) return null;
  return { goc: m[1], ma: decodeURIComponent(m[2]) };
}

export class MayChuDo {
  constructor(readonly goc: string, readonly ma: string) {}

  api(p: string): string {
    return this.goc + p + (p.includes('?') ? '&' : '?') + 't=' + encodeURIComponent(this.ma);
  }

  async boThu(): Promise<BoThu> {
    const r = await fetchGoc(this.api('/api/bo-thu'));
    if (r.status === 403) throw new Error('Sai mã truy cập. Dán lại đúng đường dẫn máy chủ in ra.');
    if (!r.ok) throw new Error('Máy chủ trả về ' + r.status);
    return r.json();
  }

  async bytes(p: string): Promise<Uint8Array> {
    const r = await fetchGoc(this.api(p));
    if (!r.ok) throw new Error('Không tải được ' + p + ' (' + r.status + ')');
    return r.bytes();
  }

  /** Một khung của chế độ luồng; `loi` khi máy chủ báo mất hoặc quá hạn chờ. */
  async khung(sau: number, hetGioMs: number): Promise<{ idx: number; bytes: Uint8Array } | { loi: string }> {
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), hetGioMs);
    try {
      const r = await fetchGoc(this.api('/api/khung?sau=' + sau), { signal: ac.signal, headers: { 'Cache-Control': 'no-store' } });
      if (!r.ok) return { loi: 'http ' + r.status };
      const idx = Number(r.headers.get('X-Khung'));
      return { idx, bytes: await r.bytes() };
    } catch {
      return { loi: ac.signal.aborted ? 'hết giờ' : 'mạng' };
    } finally {
      clearTimeout(tm);
    }
  }

  async gio(): Promise<number> {
    const r = await fetchGoc(this.api('/api/gio'), { headers: { 'Cache-Control': 'no-store' } });
    return (await r.json()).t;
  }

  async suKien(): Promise<SuKien[]> {
    const r = await fetchGoc(this.api('/api/su-kien'), { headers: { 'Cache-Control': 'no-store' } });
    return r.json();
  }

  async cat(kieu: 'dong' | 'treo', giay: number): Promise<void> {
    await fetchGoc(this.api('/api/cat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kieu, giay }),
    });
  }

  /** Gửi kết quả; máy chủ chấm, lưu tệp và trả về đường dẫn tệp .md. */
  async gui(duong: '/api/ket-qua' | '/api/ket-qua-luong', body: unknown): Promise<{ tep: string }> {
    const r = await fetchGoc(this.api(duong), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error('Máy chủ không nhận kết quả (' + r.status + ')');
    return r.json();
  }
}
