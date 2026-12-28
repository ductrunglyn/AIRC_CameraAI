/**
 * CHÍNH SÁCH TRUY CẬP API — một chỗ duy nhất quyết định ai gọi được gì.
 * (11/12/2026)
 *
 * Trước đây: gần như mọi route có `authMiddleware` / `permissionMiddleware` bị
 * comment, trong khi API mở ra Internet qua tunnel — ai có link cũng thêm, sửa,
 * xoá được camera, nhân sự, video.
 *
 * Vì sao gom về một bảng thay vì bật lại middleware trên từng route: ~120 route
 * rải ở 20 tệp, bật từng chỗ thì sót một chỗ là hở, mà không ai nhìn ra. Ở đây
 * MẶC ĐỊNH LÀ CHỈ QUẢN TRỊ; route nào muốn mở rộng hơn phải được ghi tên vào bảng
 * dưới. Thêm route mới mà quên khai báo thì nó chỉ khoá chặt hơn, không bao giờ
 * hở ra.
 *
 * Bốn mức:
 *   cong_khai  — không cần đăng nhập (trang khách /guest, đăng nhập, ảnh/âm
 *                thanh phát bằng <img>/<audio> vốn không gửi được header).
 *   dang_nhap  — tài khoản nào cũng được (hồ sơ của chính mình, đổi mật khẩu).
 *   nguoi_xem  — vai trò "Người xem" trở lên, CHỈ đọc: Tổng quan, Xem camera,
 *                Video, Lượt xuất hiện.
 *   quan_tri   — vai trò có grantAll (Admin). Mọi thứ còn lại.
 *
 * Tiến trình nội bộ (máy AI, script) không có tài khoản: chúng gửi header
 * `X-Service-Key` bằng INTERNAL_API_KEY trong .env, và chỉ được nhận khi kết nối
 * đến từ chính máy này.
 */
import crypto from "crypto";
import { NextFunction, Request, Response } from "express";

import { authMiddleware } from "./auth.middleware";
import ForbiddenError from "../errors/forbidden.error";
import { Permissions } from "../enums/permissions.enum";

type Muc = "cong_khai" | "dang_nhap" | "nguoi_xem" | "quan_tri";

const ID = "[0-9a-fA-F]{24}";

/** Mỗi biểu thức neo ^…$ để chỉ khớp đúng đường đã định — "/people" không được
 *  vô tình khớp "/people/:id/xoa". Đường không có trong bảng: chỉ quản trị. */
const QUY_TAC: { phuongThuc: string; duong: RegExp; muc: Muc }[] = [
    // ---- Công khai ----
    { phuongThuc: "GET", duong: /^\/?$/, muc: "cong_khai" },
    { phuongThuc: "POST", duong: /^\/auth\/(login|refresh-token|logout)$/, muc: "cong_khai" },
    // Trang khách /guest (giữ công khai theo quyết định 11/12/2026): danh sách
    // camera + tình trạng, và luồng MJPEG phát qua <img>.
    { phuongThuc: "GET", duong: /^\/cameras\/(stream|health)$/, muc: "cong_khai" },
    // Xem trước lúc quay khuôn mặt cũng phát qua <img> — không gắn được token.
    // Nội dung là hình camera, cùng mức lộ với luồng công khai ở trên.
    { phuongThuc: "GET", duong: /^\/cameras\/enroll-stream$/, muc: "cong_khai" },
    // Âm thanh phát qua <audio>: mã trong đường dẫn là ngẫu nhiên.
    { phuongThuc: "GET", duong: /^\/cameras\/greetings\/audio\/[^/]+$/, muc: "cong_khai" },
    { phuongThuc: "GET", duong: /^\/enroll\/audio\/[^/]+$/, muc: "cong_khai" },

    // ---- Tài khoản nào cũng được ----
    { phuongThuc: "GET", duong: /^\/auth\/me$/, muc: "dang_nhap" },
    { phuongThuc: "POST", duong: /^\/auth\/check-password$/, muc: "dang_nhap" },
    { phuongThuc: "PUT", duong: /^\/auth\/(change-password|change-avatar)$/, muc: "dang_nhap" },

    // ---- Người xem: chỉ ĐỌC ----
    // Tổng quan
    { phuongThuc: "GET", duong: /^\/reports\/(cameras|persons|severities)$/, muc: "nguoi_xem" },
    // Xem camera (web + app điện thoại)
    { phuongThuc: "GET", duong: /^\/cameras\/?$/, muc: "nguoi_xem" },
    { phuongThuc: "GET", duong: /^\/cameras\/(dropdown|frame|ai-features|greetings|greetings\/settings)$/, muc: "nguoi_xem" },
    // App điện thoại tự nhận diện: cần ngân hàng khuôn mặt (chỉ tâm cụm, không ảnh).
    { phuongThuc: "GET", duong: /^\/face\/mobile-bank$/, muc: "nguoi_xem" },
    // Video + Lượt xuất hiện
    { phuongThuc: "GET", duong: new RegExp(`^/videos(/${ID})?/?$`), muc: "nguoi_xem" },
    { phuongThuc: "GET", duong: new RegExp(`^/person-appearances(/groups|/${ID})?/?$`), muc: "nguoi_xem" },
    // Tên người để hiện trong video/lượt xuất hiện. Các trường cá nhân bị lọc
    // khỏi phản hồi (xem TRUONG_AN).
    { phuongThuc: "GET", duong: new RegExp(`^/people(/dropdown|/${ID})?/?$`), muc: "nguoi_xem" },
    // Danh mục cho ô lọc (tên vị trí, hành vi, mức độ, chức vụ).
    { phuongThuc: "GET", duong: /^\/(locations|behaviors|severities|positions)(\/dropdown)?\/?$/, muc: "nguoi_xem" },
];

/** Trường bị gỡ khỏi MỌI phản hồi cho người không phải quản trị (kể cả khách):
 *  mật khẩu camera nằm trong connection_string; còn lại là thông tin cá nhân. */
const TRUONG_AN = new Set(["connection_string", "password", "birth_date", "phone_number", "email", "address", "face_video_url"]);

const mucCua = (phuongThuc: string, duong: string): Muc => {
    for (const q of QUY_TAC) {
        if (q.phuongThuc === phuongThuc && q.duong.test(duong)) return q.muc;
    }
    return "quan_tri";
};

const laMayNay = (req: Request) => {
    const ip = req.socket.remoteAddress || "";
    return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
};

const khoaNoiBoDung = (req: Request) => {
    const khoa = process.env.INTERNAL_API_KEY;
    const gui = req.header("x-service-key");
    if (!khoa || !gui || !laMayNay(req)) return false;
    const a = Buffer.from(khoa);
    const b = Buffer.from(gui);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const locSau = (v: any, sau = 0): any => {
    if (sau > 8 || v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map((x) => locSau(x, sau + 1));
    // Tài liệu mongoose: chuyển sang đối tượng thường trước khi lọc.
    const o = typeof v.toJSON === "function" && !(v instanceof Date) ? v.toJSON() : v;
    if (o === null || typeof o !== "object" || o instanceof Date) return o;
    const r: any = {};
    for (const k of Object.keys(o)) {
        if (!TRUONG_AN.has(k)) r[k] = locSau(o[k], sau + 1);
    }
    return r;
};

/** Bọc res.json để gỡ TRUONG_AN trước khi gửi. */
const anTruongNhayCam = (res: Response) => {
    const goc = res.json.bind(res);
    res.json = (body: any) => goc(locSau(body));
};

const coQuyenXem = (req: Request) =>
    !!req.userData?.grantAll || !!req.userData?.permissions?.has(Permissions.MONITOR_VIEW);

export const chinhSachTruyCap = (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "OPTIONS") return next();

    // Tiến trình nội bộ trên chính máy này: toàn quyền, không lọc. Đánh dấu để
    // authMiddleware còn gắn riêng trên vài route (users, roles…) cũng cho qua.
    if (khoaNoiBoDung(req)) {
        (req as any).dichVuNoiBo = true;
        req.userData = { userId: undefined as unknown as string, username: "he-thong-noi-bo", grantAll: true };
        return next();
    }

    const muc = mucCua(req.method, req.path);

    if (muc === "cong_khai") {
        anTruongNhayCam(res);
        return next();
    }

    // Từ đây phải đăng nhập. authMiddleware trả 401 khi thiếu/hỏng token — giao
    // diện dựa vào đó để tự làm mới phiên.
    authMiddleware(req, res, (loi?: any) => {
        if (loi) return next(loi);
        if (req.userData?.grantAll) return next();

        anTruongNhayCam(res);
        if (muc === "dang_nhap") return next();
        if (muc === "nguoi_xem" && coQuyenXem(req)) return next();
        return next(new ForbiddenError("You don't have required permission"));
    });
};
