/** Định dạng hiển thị dùng chung, giữ đúng quy ước của trang web. */

const NGUOI_LA = /^Stranger\s+(\d+)$/i;
const NGUOI_CU = /^Nguoi\s+Cu\s+(\d+)$/i;

/** Nhãn máy AI lưu không dấu ("Stranger 14", "Nguoi Cu 1"); giao diện hiện tiếng Việt
 *  (frontend/modules/people/tenNguoi.ts). */
export function hienTen(ten: string | null | undefined): string {
  const s = String(ten ?? '').trim();
  let m = NGUOI_CU.exec(s);
  if (m) return `Người cũ ${m[1]}`;
  m = NGUOI_LA.exec(s);
  if (m) return `Người lạ ${m[1]}`;
  return s;
}

export const laNguoiLa = (ten?: string | null) => NGUOI_LA.test(String(ten ?? '').trim());

const hai = (n: number) => String(n).padStart(2, '0');

export const gio = (s: string | Date) => {
  const d = new Date(s);
  return `${hai(d.getHours())}:${hai(d.getMinutes())}`;
};

/** "2026-12-04" -> "04/12" */
export const ngay = (s: string) => s.split('-').reverse().slice(0, 2).join('/');

export const ngayGio = (s: string | Date) => {
  const d = new Date(s);
  return `${hai(d.getDate())}/${hai(d.getMonth() + 1)} ${gio(d)}`;
};

export const thoiLuong = (giay: number) => {
  const g = Math.max(0, Math.round(giay));
  return g >= 60 ? `${Math.floor(g / 60)}:${hai(g % 60)}` : `${g} giây`;
};

/* Ảnh thu nhỏ Cloudinary dựng ngay trên URL, đúng chuỗi biến đổi trang web dùng
 * (frontend/layout/utils/media.ts) để Cloudinary trả lại ảnh đã tạo sẵn thay vì
 * tạo thêm bản mới (tín dụng biến đổi của gói miễn phí có hạn). */
const UPLOAD = '/upload/';
const boBienDoi = (tail: string) => tail.replace(/^(?:[a-z]{1,3}_[^/]+\/)+/, '');

export function anhThu(url?: string | null, size = 96): string | null {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes(UPLOAD)) return url ?? null;
  const [dau, duoi] = url.split(UPLOAD);
  return `${dau}${UPLOAD}w_${size},h_${size},c_fill,g_face,q_auto/${boBienDoi(duoi)}`;
}

export function anhVideo(url?: string | null, size = 108, mat = false): string | null {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes(UPLOAD)) return null;
  const [dau, duoi] = url.split(UPLOAD);
  const bd = `so_1,w_${size},h_${size},c_fill,${mat ? 'g_face' : 'g_auto'},q_auto,f_jpg`;
  return `${dau}${UPLOAD}${bd}/${boBienDoi(duoi).replace(/\.[a-z0-9]+$/i, '.jpg')}`;
}
