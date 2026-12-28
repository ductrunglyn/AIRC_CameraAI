// Font tiêu đề: Be Vietnam Pro — bộ chữ do người Việt thiết kế, dấu tiếng Việt
// được vẽ riêng chứ không chồng dấu tự động, nên "Đăng nhập", "Người lạ" không
// bị dấu đè lên nhau ở cỡ lớn.
//
// next/font tải tệp lúc BUILD rồi tự phục vụ từ máy mình, nên trình duyệt người
// xem không cần gọi Google Fonts. Chỉ dùng cho TIÊU ĐỀ (qua biến --font-display);
// chữ thân vẫn là font hệ thống của bộ chủ đề để bảng dữ liệu không đổi nhịp.
import { Be_Vietnam_Pro } from 'next/font/google';

export const fontTieuDe = Be_Vietnam_Pro({
    subsets: ['vietnamese', 'latin'],
    weight: ['500', '600', '700'],
    display: 'swap',
    variable: '--font-display'
});
