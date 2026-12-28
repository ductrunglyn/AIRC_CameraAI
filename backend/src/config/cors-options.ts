import cors from "cors";

// Nhận danh sách ngăn cách bởi dấu phẩy: máy còn được mở ra ngoài qua tunnel
// trong khi vẫn phải truy cập được từ trong mạng.
const FE_BASE_URL = process.env.FE_BASE_URL;

// Tunnel dạng nhanh (trycloudflare.com) ĐỔI TÊN MIỀN mỗi lần cloudflared khởi
// động lại. Chỉ ghi cứng một tên miền vào .env thì lần khởi động lại nào cũng
// thành sự cố "không đăng nhập được" — và triệu chứng đánh lạc hướng hoàn toàn:
// mật khẩu vẫn đúng, backend vẫn trả 200 khi gọi thẳng 127.0.0.1, chỉ đường qua
// tunnel là bị chặn. Đã xảy ra ngày 17/8.
//
// Đặt ALLOW_QUICK_TUNNEL=false để tắt nếu về sau dùng tên miền cố định.
const ALLOW_QUICK_TUNNEL = (process.env.ALLOW_QUICK_TUNNEL ?? "true").toLowerCase() !== "false";
const QUICK_TUNNEL_HOST = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;

const allowedOrigins: string[] = [
    "http://localhost:3001",
    "http://127.0.0.1:3001",
    "http://localhost:8090",
    "http://127.0.0.1:8090",
    "http://a36a0a125b14.sn.mynetname.net:3001",
    ...(FE_BASE_URL ? FE_BASE_URL.split(",").map((u) => u.trim()).filter(Boolean) : []),
];

// Check if origin is allowed
const isOriginAllowed = (origin: string | undefined): boolean => {
    // Không có Origin nghĩa là không phải yêu cầu từ trình duyệt (curl, máy chủ
    // gọi nhau) — CORS không áp dụng.
    if (!origin) return true;
    if (allowedOrigins.includes(origin)) return true;
    return ALLOW_QUICK_TUNNEL && QUICK_TUNNEL_HOST.test(origin);
};

// CORS options
export const corsOptions: cors.CorsOptions = {
    origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
            callback(null, true);
        } else {
            callback(new Error(`CORS policy does not allow access from origin: ${origin}`));
        }
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "PUT", "OPTIONS"],
    credentials: true, // Allow credentials (e.g., cookies)
    optionsSuccessStatus: 200, // Set success status for OPTIONS preflight
    exposedHeaders: ['Content-Type', 'Content-Length', 'Content-Disposition'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
    maxAge: 86400 // Cache preflight requests for 24 hours
};
