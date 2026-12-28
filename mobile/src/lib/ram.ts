/**
 * RAM của chính tiến trình app. Android: đọc /proc/self/status (VmRSS = đang dùng,
 * VmHWM = đỉnh từ lúc mở app). iOS không có /proc: trả null, đo bằng Xcode
 * Instruments hoặc ghi tay từ công cụ của hệ điều hành.
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export type Ram = { dang_dung_mb: number; dinh_mb: number };

let tep: File | null = null;
let hong = Platform.OS !== 'android';

export function docRam(): Ram | null {
  if (hong) return null;
  try {
    if (!tep) tep = new File('file:///proc/self/status');
    const s = tep.textSync();
    const kb = (k: string) => {
      const m = s.match(new RegExp('^' + k + ':\\s+(\\d+)\\s*kB', 'm'));
      return m ? Number(m[1]) : NaN;
    };
    const rss = kb('VmRSS');
    const hwm = kb('VmHWM');
    if (!Number.isFinite(rss)) throw new Error('không có VmRSS');
    return { dang_dung_mb: +(rss / 1024).toFixed(1), dinh_mb: +((Number.isFinite(hwm) ? hwm : rss) / 1024).toFixed(1) };
  } catch {
    hong = true;
    return null;
  }
}

/** Theo dõi đỉnh RSS trong một đoạn đo (VmHWM là đỉnh của cả phiên, không tách được theo cấu hình). */
export class DinhRam {
  dinh = 0;
  lay() {
    const r = docRam();
    if (r && r.dang_dung_mb > this.dinh) this.dinh = r.dang_dung_mb;
  }
  ket(): number | null {
    return this.dinh > 0 ? this.dinh : null;
  }
}
