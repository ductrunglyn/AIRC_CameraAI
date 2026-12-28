/**
 * Gọi backend AI Camera (Express, /api). Đăng nhập lấy accessToken (Bearer);
 * refreshToken nằm trong cookie httpOnly, bộ cookie của hệ điều hành tự giữ và
 * tự gửi lại khi gọi /auth/refresh-token. App KHÔNG lưu mật khẩu.
 */
import { layCaiDat } from './cai-dat';

let token: string | null = null;
let nguoiDung: { username?: string; full_name?: string } | null = null;
const nghe = new Set<() => void>();

export function daDangNhap() {
  return !!token;
}
export function layNguoiDung() {
  return nguoiDung;
}
export function ngheDangNhap(f: () => void) {
  nghe.add(f);
  return () => { nghe.delete(f); };
}
const bao = () => nghe.forEach((f) => f());

function goc(): string {
  const h = layCaiDat().heThong;
  if (!h) throw new Error('Chưa nhập địa chỉ hệ thống (Cài đặt).');
  return h.replace(/\/+$/, '') + '/api';
}

export async function dangNhap(username: string, password: string): Promise<void> {
  const r = await fetch(goc() + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    credentials: 'include',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.accessToken) throw new Error(j.message || `Đăng nhập không được (${r.status})`);
  token = j.accessToken;
  nguoiDung = j.data ?? { username };
  bao();
}

export async function dangXuat(): Promise<void> {
  try {
    await fetch(goc() + '/auth/logout', { method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, credentials: 'include' });
  } catch { /* bỏ qua */ }
  token = null;
  nguoiDung = null;
  bao();
}

async function lamMoi(): Promise<boolean> {
  try {
    const r = await fetch(goc() + '/auth/refresh-token', { method: 'POST', credentials: 'include' });
    if (!r.ok) return false;
    const j = await r.json();
    token = j.accessToken ?? null;
    return !!token;
  } catch {
    return false;
  }
}

/** GET có Bearer; gặp 401 thì làm mới token một lần rồi thử lại. */
export async function lay<T>(duong: string): Promise<T> {
  const goi = () => fetch(goc() + duong, { headers: token ? { Authorization: 'Bearer ' + token } : {}, credentials: 'include' });
  let r = await goi();
  if (r.status === 401 && (await lamMoi())) r = await goi();
  if (r.status === 401) { token = null; bao(); throw new Error('Phiên đăng nhập đã hết. Đăng nhập lại.'); }
  if (!r.ok) throw new Error(`Hệ thống trả về ${r.status}`);
  return r.json();
}

export function urlHeThong(duong: string): string {
  return goc() + duong;
}

export function tieuDeXacThuc(): Record<string, string> {
  return token ? { Authorization: 'Bearer ' + token } : {};
}

export type NhomLuot = {
  _id: string;
  kind: 'known' | 'stranger' | string;
  day: string;
  person_id: string;
  display_name: string;
  person_code: string;
  position_display: string;
  count: number;
  first_seen: string;
  last_seen: string;
  total_seconds: number;
  faces: string[];
  face_count: number;
  cameras: { camera_id: string; camera_code: string; camera_name: string; location_name: string }[];
};

export type TrangLuot = {
  page: number;
  pages: number;
  total: number;
  data: NhomLuot[];
  days: { day: string; people: number; appearances: number }[];
};

export type Camera = { _id: string; code?: string; name?: string; camera_code?: string; camera_name?: string; status?: string };

/** Danh sách camera, chỉ giữ mã, tên, trạng thái; xếp theo mã như các ô chọn trên web.
 *  API /cameras còn trả chuỗi kết nối (có mật khẩu camera): KHÔNG giữ, KHÔNG hiện. */
export async function taiCamera(): Promise<Camera[]> {
  const r = await lay<{ data: any[] }>('/cameras?limit=100');
  return r.data
    .map((c) => ({ _id: String(c._id), camera_code: c.camera_code, camera_name: c.camera_name, status: c.status }))
    .sort((a, b) => String(a.camera_code ?? '').localeCompare(String(b.camera_code ?? ''), 'vi', { numeric: true }));
}

/** Tên người theo id (video chỉ lưu person_ids). Chỉ giữ tên và mã. */
export async function taiTenNguoi(): Promise<Map<string, string>> {
  const r = await lay<{ data: { _id: string; full_name?: string }[] }>('/people?limit=1000');
  return new Map(r.data.map((p) => [String(p._id), p.full_name ?? '']));
}
