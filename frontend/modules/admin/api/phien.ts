// Phiên đăng nhập dùng chung cho MỌI lệnh gọi API từ trình duyệt — 11/12/2026.
//
// Từ khi backend khoá API theo vai trò, lệnh gọi nào thiếu token là nhận 401.
// Mà trong mã giao diện có ~70 chỗ gọi bằng `axios` trần hoặc `fetch` chứ không
// qua `api` (modules/admin/api/api.tsx, nơi duy nhất từng gắn token). Sửa từng
// chỗ thì chỗ nào sót sẽ chỉ lộ ra khi đúng nút đó được bấm. Ở đây gắn một lần
// cho cả `axios` mặc định lẫn `window.fetch`, chỉ với URL trỏ vào API của mình.
//
// Làm mới phiên CHỈ ĐI MỘT ĐƯỜNG (lamMoiPhien): refresh token xoay vòng theo từng
// phiên, nên hai lần làm mới chạy song song thì lần sau dùng token mà lần trước
// vừa vô hiệu — văng ra trang đăng nhập dù phiên vẫn còn.
import axios from 'axios';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '/api';

let fetchGoc: typeof fetch | null = null;

/** URL này có trỏ vào API backend của hệ thống không (tuyệt đối hay tương đối đều được). */
export function laApi(url: string | undefined | null): boolean {
    if (!url || typeof window === 'undefined') return false;
    try {
        const u = new URL(url, window.location.href);
        const g = new URL(API_BASE, window.location.href);
        return u.origin === g.origin && u.pathname.startsWith(g.pathname.replace(/\/$/, ''));
    } catch {
        return false;
    }
}

const laDuongPhien = (url: string) => /\/auth\/(login|refresh-token|logout)\b/.test(url);

export const layToken = () => (typeof window === 'undefined' ? null : localStorage.getItem('accessToken'));

let dangLamMoi: Promise<string | null> | null = null;

/** Xin access token mới bằng cookie refreshToken. Hết phiên thì đưa về trang đăng nhập. */
export function lamMoiPhien(): Promise<string | null> {
    if (dangLamMoi) return dangLamMoi;
    dangLamMoi = (async () => {
        try {
            const f = fetchGoc ?? fetch;
            const r = await f(`${API_BASE}/auth/refresh-token`, { method: 'POST', credentials: 'include' });
            if (!r.ok) throw new Error(`refresh ${r.status}`);
            const { accessToken } = await r.json();
            if (!accessToken) throw new Error('no token');
            localStorage.setItem('accessToken', accessToken);
            return accessToken as string;
        } catch {
            // Phiên đã hết: xoá luôn thông tin người dùng, không thì giao diện vẫn coi
            // là đang đăng nhập. Backend đã xoá cookie refreshToken nên /auth/login
            // không bị middleware đẩy ngược về trang chủ.
            localStorage.removeItem('accessToken');
            localStorage.removeItem('user');
            if (!window.location.pathname.startsWith('/auth/') && !window.location.pathname.startsWith('/guest')) {
                window.location.href = '/auth/login';
            }
            return null;
        } finally {
            setTimeout(() => (dangLamMoi = null), 0);
        }
    })();
    return dangLamMoi;
}

let daGan = false;

/** Gắn token cho axios mặc định và window.fetch. Gọi một lần ở gốc ứng dụng. */
export function ganXacThucToanCuc() {
    if (daGan || typeof window === 'undefined') return;
    daGan = true;

    // ---- axios mặc định ----
    axios.defaults.withCredentials = true;
    axios.interceptors.request.use((cfg) => {
        const tok = layToken();
        if (tok && laApi(cfg.url) && !cfg.headers?.Authorization) {
            cfg.headers.Authorization = `Bearer ${tok}`;
        }
        return cfg;
    });
    axios.interceptors.response.use(undefined, async (error) => {
        const cfg = error?.config;
        if (error?.response?.status === 401 && cfg && !cfg._daThuLai && laApi(cfg.url) && !laDuongPhien(cfg.url)) {
            cfg._daThuLai = true;
            const tok = await lamMoiPhien();
            if (tok) {
                cfg.headers = { ...(cfg.headers || {}), Authorization: `Bearer ${tok}` };
                return axios(cfg);
            }
        }
        return Promise.reject(error);
    });

    // ---- fetch ----
    fetchGoc = window.fetch.bind(window);
    const goc = fetchGoc;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (!laApi(url) || laDuongPhien(url)) return goc(input, init);

        const goi = (tok: string | null) => {
            const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
            if (tok && !h.has('Authorization')) h.set('Authorization', `Bearer ${tok}`);
            return goc(input, { ...init, headers: h, credentials: init?.credentials ?? 'include' });
        };

        const res = await goi(layToken());
        if (res.status !== 401) return res;
        const tok = await lamMoiPhien();
        return tok ? goi(tok) : res;
    };
}
