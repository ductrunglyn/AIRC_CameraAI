/**
 * Tên hiển thị của hai loại nhãn máy AI dùng, Việt hoá ở giao diện:
 *
 *   "Stranger 14" -> "Người lạ 14"  người lạ CHƯA huấn luyện, mã tạm do camera gắn
 *   "Nguoi Cu 1"  -> "Người cũ 1"   người lạ ĐÃ được duyệt vào nhận diện (tab Người
 *                                    lạ, trang Huấn luyện khuôn mặt), chưa có tên thật
 *
 * Cả hai lưu KHÔNG DẤU vì tên còn được vẽ lên khung hình bằng cv2.putText (không
 * vẽ được chữ Unicode) và là nhãn trong kho khuôn mặt.
 */
const NGUOI_LA = /^Stranger\s+(\d+)$/i;
const NGUOI_CU = /^Nguoi\s+Cu\s+(\d+)$/i;

export const laNguoiCu = (name?: string | null) => NGUOI_CU.test(String(name ?? '').trim());

export const hienTen = (name: string | null | undefined, t: (k: string) => string): string => {
    const s = String(name ?? '').trim();
    let m = NGUOI_CU.exec(s);
    if (m) return `${t('Returning person')} ${m[1]}`;
    m = NGUOI_LA.exec(s);
    if (m) return `${t('Stranger')} ${m[1]}`;
    return s;
};
