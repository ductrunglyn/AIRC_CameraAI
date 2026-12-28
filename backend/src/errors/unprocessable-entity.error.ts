import HttpException from "./http-exception.error";

/**
 * 422 — yêu cầu hợp lệ về cú pháp nhưng không thực hiện được.
 *
 * Dùng cho các thao tác điều khiển camera thất bại (không mở được webcam, RTSP
 * không tới được, AI Server không phản hồi). Trước đây những trường hợp này trả
 * về 502; khi truy cập qua Cloudflare Tunnel, edge của Cloudflare THAY THẾ mọi
 * phản hồi 5xx từ origin bằng trang "Bad gateway" của nó, nên thông báo lỗi thật
 * không bao giờ tới được trình duyệt. Lỗi 4xx thì được giữ nguyên.
 */
class UnprocessableEntityError extends HttpException {
    constructor(message: string) {
        super(message, 422, null);
    }
}

export default UnprocessableEntityError;
