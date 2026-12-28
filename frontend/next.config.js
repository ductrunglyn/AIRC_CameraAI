/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    // swcMinify: true,

    // Ở chế độ dev, Next chặn request tới /_next/* đến từ origin khác localhost.
    // Cần khai báo hostname của tunnel thì máy ngoài mạng mới tải được asset.
    allowedDevOrigins: [
        '*.trycloudflare.com',
        ...(process.env.TUNNEL_HOST ? [process.env.TUNNEL_HOST] : [])
    ],

    // Cho phép NEXT_PUBLIC_API_BASE_URL dùng đường dẫn TƯƠNG ĐỐI "/api".
    //
    // Vì sao cần: biến NEXT_PUBLIC_* bị nướng cứng vào bundle lúc build. Trước đây
    // nó chứa tên miền tunnel, mà cloudflared cấp tên miền mới sau mỗi lần chạy
    // lại — và Cloudflare còn tự thu hồi tên miền cũ (đã xảy ra ngày 15/8, tunnel
    // chạy được 3 ngày thì ngừng phân giải). Mỗi lần như vậy phải build lại toàn
    // bộ frontend, nếu không trang web gọi API tới tên miền đã chết.
    //
    // Dùng "/api" thì trình duyệt luôn gọi đúng tên miền đang mở trang, tunnel đổi
    // bao nhiêu lần cũng không cần build lại. Rewrite dưới đây lo nốt trường hợp
    // vào thẳng cổng 3001 (không qua proxy 8090): Next tự chuyển tiếp sang backend.
    async rewrites() {
        const backend = process.env.BACKEND_ORIGIN || 'http://127.0.0.1:8081';
        return [{ source: '/api/:path*', destination: `${backend}/api/:path*` }];
    },

    webpack: (config, { isServer }) => {
        // Fix cho face-api.js
        if (!isServer) {
            config.resolve.fallback = {
                ...config.resolve.fallback,
                fs: false,
                path: false,
                os: false,
                encoding: false,
                stream: false,
                http: false,
                https: false,
                buffer: false,
                process: false,
                util: false,
                crypto: false,
                net: false,
                tls: false,
                child_process: false,
                dns: false,
            };
        }
        
        // Ignore specific warnings
        config.ignoreWarnings = [
            { module: /node_modules\/face-api\.js/ },
            { module: /node_modules\/@tensorflow/ }
        ];
        
        return config;
    }
};

module.exports = nextConfig;
