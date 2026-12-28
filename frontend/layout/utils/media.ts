/** Dựng ảnh thu nhỏ từ URL Cloudinary mà KHÔNG cần gọi thêm API.
 *
 *  Hệ thống đầy khuôn mặt và video, nhưng danh sách đang hiển thị chúng thành
 *  chuỗi id 24 ký tự. Vấn đề là các bảng chỉ có URL video, không có sẵn ảnh đại
 *  diện — mà gọi thêm một yêu cầu cho mỗi dòng thì bảng 25 dòng thành 25 lượt
 *  gọi mạng.
 *
 *  Cloudinary tự trích được khung hình từ video ngay trên URL: đổi đuôi `.mp4`
 *  thành `.jpg` rồi chèn chuỗi biến đổi. Không tốn yêu cầu nào của mình, ảnh
 *  được Cloudinary tạo một lần rồi nằm trong bộ đệm biên của họ.
 *
 *      .../video/upload/f_auto/v123/abc.mp4
 *   -> .../video/upload/so_1,w_96,h_96,c_fill,g_face,q_auto,f_jpg/v123/abc.jpg
 *
 *  so_1     lấy khung ở giây thứ 1 (giây 0 thường là lúc camera chưa lấy nét)
 *  c_fill   cắt đầy khung thay vì bóp méo
 *  g_face   ưu tiên khuôn mặt khi cắt — có mặt thì bám mặt, không có thì cắt giữa
 */

const CLOUDINARY_UPLOAD = '/upload/';

interface ThumbOptions {
    /** Cạnh của ảnh vuông, tính bằng điểm ảnh. */
    size?: number;
    /** Bám khuôn mặt khi cắt. Bật cho ảnh người, tắt cho cảnh quay chung. */
    face?: boolean;
    /** Giây lấy khung hình. Chỉ áp dụng cho video. */
    second?: number;
}

/** Ảnh thu nhỏ lấy từ một video Cloudinary. Trả về null nếu URL không dùng được. */
export function videoPoster(url?: string | null, opts: ThumbOptions = {}): string | null {
    if (!url || !url.includes('res.cloudinary.com') || !url.includes(CLOUDINARY_UPLOAD)) return null;

    const { size = 96, face = false, second = 1 } = opts;
    const transform = [
        `so_${second}`,
        `w_${size}`,
        `h_${size}`,
        'c_fill',
        face ? 'g_face' : 'g_auto',
        'q_auto',
        'f_jpg'
    ].join(',');

    const [head, tail] = url.split(CLOUDINARY_UPLOAD);
    // Bỏ các chuỗi biến đổi có sẵn (ví dụ `f_auto/`) để không chồng lên nhau.
    const rest = tail.replace(/^(?:[a-z]{1,3}_[^/]+\/)+/, '');
    return `${head}${CLOUDINARY_UPLOAD}${transform}/${rest.replace(/\.[a-z0-9]+$/i, '.jpg')}`;
}

/** Ảnh thu nhỏ lấy từ một ẢNH Cloudinary. */
export function imageThumb(url?: string | null, opts: ThumbOptions = {}): string | null {
    if (!url || !url.includes('res.cloudinary.com') || !url.includes(CLOUDINARY_UPLOAD)) return url ?? null;

    const { size = 96, face = true } = opts;
    const transform = [`w_${size}`, `h_${size}`, 'c_fill', face ? 'g_face' : 'g_auto', 'q_auto'].join(',');
    const [head, tail] = url.split(CLOUDINARY_UPLOAD);
    const rest = tail.replace(/^(?:[a-z]{1,3}_[^/]+\/)+/, '');
    return `${head}${CLOUDINARY_UPLOAD}${transform}/${rest}`;
}
