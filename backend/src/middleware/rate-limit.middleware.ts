import rateLimit from "express-rate-limit";

/**
 * Giới hạn tần suất cho những endpoint TỐN CPU theo thiết kế.
 *
 * Vì sao đăng nhập cần cái này còn các trang khác thì không: kiểm mật khẩu bằng
 * bcrypt cost 10 tốn ~58ms CPU mỗi lượt — cố ý chậm, để không ai dò được mật
 * khẩu bằng cách thử hàng triệu lần. Nhưng chính sự cố ý chậm đó biến endpoint
 * này thành chỗ yếu nhất: đo ngày 27/8/2026, 250 kết nối đăng nhập cùng lúc đẩy
 * thời gian chờ lên 27 giây, và người chỉ đang XEM trang cũng phải chờ 15 giây
 * vì kết nối mới xếp hàng phía sau. Không cần biết mật khẩu vẫn làm được — chỉ
 * cần gửi request.
 *
 * Mọi endpoint đọc dữ liệu khác đều dưới 12ms nên không cần chặn; đặt giới hạn
 * lên chúng chỉ làm phiền người dùng thật.
 */

// Đếm theo ĐỊA CHỈ IP, cửa sổ 5 phút.
//
// 20 lượt / 5 phút là rộng rãi cho người dùng thật: gõ sai mật khẩu vài lần,
// đăng nhập lại sau khi hết phiên, mở nhiều tab — vẫn không chạm. Nhưng nó cắt
// đứt kiểu bắn hàng trăm request mỗi giây.
//
// KHÔNG đặt quá chặt: cả văn phòng đi qua cùng một địa chỉ IP ra ngoài, và toàn
// bộ khách xem qua tunnel Cloudflare cũng vậy — chặn nhầm thì cả phòng không
// đăng nhập được.
/**
 * Địa chỉ IP thật của người gọi, đọc TẠI ĐÂY thay vì bật `trust proxy` toàn cục.
 *
 * Bật trust proxy ở mức ứng dụng bắt Express phân tích header proxy trên mọi
 * request; đo được là mất 30% năng suất toàn hệ thống (500 người đồng thời:
 * 881 req/s xuống 584 req/s, kèm 11,5% lỗi kết nối). Đọc thẳng ở đây thì chỉ
 * route đăng nhập trả giá, mà route này mỗi người gọi vài lần một ngày.
 *
 * GIỚI HẠN CẦN BIẾT: X-Forwarded-For do client tự khai, nên người trong cùng
 * mạng LAN gọi thẳng cổng 8081 có thể bịa IP mới cho mỗi lần thử và thoát giới
 * hạn. Chấp nhận được vì lớp chặn thật sự nằm ở chỗ khác: từ 27/8/2026 việc băm
 * mật khẩu đã chuyển sang bcrypt native chạy ngoài luồng chính, nên bão đăng
 * nhập không còn làm treo cả trang web như trước — nó chỉ làm người đăng nhập
 * phải xếp hàng. Giới hạn này là lớp phòng thủ thêm, không phải lớp duy nhất.
 * Muốn chặn chắc thì phải chặn ở proxy, nơi header không bịa được.
 */
function ipThat(req: any): string {
    // Cloudflare ghi header này và ghi đè mọi giá trị client tự đặt.
    const cf = req.headers["cf-connecting-ip"];
    if (typeof cf === "string" && cf) return cf;
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string" && xff) return xff.split(",")[0].trim();
    return req.socket?.remoteAddress || req.ip || "khong-ro";
}

export const gioiHanDangNhap = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: Number(process.env.LOGIN_RATE_LIMIT || 20),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: ipThat,
    // Tự đọc header nên phải tắt phần kiểm tra của thư viện; nếu không nó thấy
    // có X-Forwarded-For mà `trust proxy` chưa bật thì báo lỗi cấu hình.
    validate: { xForwardedForHeader: false, trustProxy: false },
    // Lượt đăng nhập THÀNH CÔNG không tính vào hạn mức: người dùng thật đăng
    // nhập được thì không phải mối đe doạ, còn kẻ dò mật khẩu thì gần như luôn
    // thất bại. Cách này chặn đúng thứ cần chặn mà hầu như không phiền ai.
    skipSuccessfulRequests: true,
    message: {
        success: false,
        message: "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.",
    },
});
