// Quyền của người đang đăng nhập — 11/12/2026.
//
// Hai vai trò: Quản trị (grantAll) làm được mọi thứ; Người xem (quyền
// monitor.view) chỉ XEM bốn trang dưới đây. Giao diện dùng hook này để ẩn menu,
// chặn trang và giấu nút Thêm/Sửa/Xoá — nhưng đó chỉ là cho gọn mắt. Chốt chặn
// thật nằm ở backend (middleware/chinh-sach-truy-cap.middleware.ts): gọi thẳng
// API vẫn bị từ chối.
import { useUserContext } from '@/layout/context/usercontext';
import { Permissions } from '@/enums/permissions.enums';

/** Trang Người xem được mở. Thêm trang ở đây thì nhớ mở API tương ứng ở backend. */
export const TRANG_NGUOI_XEM = ['/', '/stream', '/video_lastest', '/person_appearances', '/user-info'];

export function useQuyen() {
    const { user } = useUserContext();
    const u = user as any;
    const laQuanTri = !!u?.grantAll;
    const coQuyen = (p: string) => laQuanTri || !!u?.permissions?.includes(p);
    const xemDuoc = laQuanTri || coQuyen(Permissions.MONITOR_VIEW);
    return {
        laQuanTri,
        /** Không phải quản trị: giấu mọi nút thêm, sửa, xoá, cấu hình. */
        chiXem: !laQuanTri,
        coQuyen,
        duocVaoTrang: (duong: string) => laQuanTri || (xemDuoc && TRANG_NGUOI_XEM.includes(duong)) || duong === '/user-info'
    };
}
