/**
 * Reverse proxy gộp frontend + backend về CHUNG MỘT hostname, để mở ra Internet
 * qua một tunnel duy nhất.
 *
 *   /api/*  ->  backend  (127.0.0.1:8081)
 *   /*      ->  frontend (127.0.0.1:3001)
 *
 * Vì sao phải gộp thay vì mở 2 tunnel riêng:
 *   - Cookie `refreshToken` được backend set với sameSite: "strict". Cookie bỏ qua
 *     port nhưng KHÔNG bỏ qua hostname, nên FE và BE phải cùng hostname thì trình
 *     duyệt mới gửi kèm cookie.
 *   - `middleware.ts` của Next đọc cookie `refreshToken` trên chính domain của FE.
 *     Nếu BE nằm ở hostname khác, cookie không bao giờ tới được FE -> lặp vô hạn
 *     về /guest.
 *
 * Luồng video là MJPEG (multipart/x-mixed-replace) nên mọi thứ đều được pipe
 * thẳng, không buffer, không nén.
 *
 * Chạy:  node scripts/tunnel-proxy.js
 * Cấu hình qua env: PROXY_PORT, FRONTEND_PORT, BACKEND_PORT
 */

const http = require('http');

const PROXY_PORT = +(process.env.PROXY_PORT || 8090);
const FRONTEND = { host: '127.0.0.1', port: +(process.env.FRONTEND_PORT || 3001) };
const BACKEND = { host: '127.0.0.1', port: +(process.env.BACKEND_PORT || 8081) };

const pickTarget = (url) => (url === '/api' || url.startsWith('/api/') ? BACKEND : FRONTEND);

const server = http.createServer((clientReq, clientRes) => {
    const target = pickTarget(clientReq.url);

    // Giữ nguyên Host mà trình duyệt gửi lên: middleware của Next dùng request.url
    // để dựng redirect (vd. -> /guest). Nếu ghi đè thành localhost thì người dùng
    // ngoài mạng sẽ bị đá về localhost.
    const headers = { ...clientReq.headers };
    const forwardedProto = clientReq.headers['x-forwarded-proto'] || 'http';
    headers['x-forwarded-proto'] = forwardedProto;
    headers['x-forwarded-host'] = clientReq.headers['x-forwarded-host'] || clientReq.headers.host;
    headers['x-forwarded-for'] = clientReq.socket.remoteAddress;
    // Không nhận nội dung đã nén, để stream MJPEG đi thẳng không qua tầng giải nén.
    delete headers['accept-encoding'];

    const proxyReq = http.request(
        { host: target.host, port: target.port, method: clientReq.method, path: clientReq.url, headers },
        (proxyRes) => {
            clientRes.writeHead(proxyRes.statusCode, proxyRes.headers);
            proxyRes.pipe(clientRes);
        }
    );

    proxyReq.on('error', (err) => {
        const name = target === BACKEND ? 'backend' : 'frontend';
        if (!clientRes.headersSent) {
            clientRes.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        clientRes.end(`502 - Khong ket noi duoc toi ${name} (${target.host}:${target.port}): ${err.message}`);
    });

    clientReq.pipe(proxyReq);
});

// WebSocket: chỉ frontend cần (hot-reload của Next dev).
server.on('upgrade', (req, socket, head) => {
    const target = pickTarget(req.url);
    const proxyReq = http.request({
        host: target.host,
        port: target.port,
        method: req.method,
        path: req.url,
        headers: { ...req.headers }
    });

    proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
        const statusLine = Object.entries(proxyRes.headers)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\r\n');
        socket.write(`HTTP/1.1 101 Switching Protocols\r\n${statusLine}\r\n\r\n`);
        if (proxyHead && proxyHead.length) proxySocket.unshift(proxyHead);
        proxySocket.setNoDelay(true);
        socket.setNoDelay(true);
        proxySocket.pipe(socket).pipe(proxySocket);
    });

    proxyReq.on('error', () => socket.destroy());
    if (head && head.length) proxyReq.write(head);
    proxyReq.end();
});

// Stream MJPEG là kết nối sống lâu - không được tự ngắt vì "idle".
server.timeout = 0;
server.keepAliveTimeout = 0;
server.headersTimeout = 0;

server.listen(PROXY_PORT, '127.0.0.1', () => {
    console.log(`[proxy] http://127.0.0.1:${PROXY_PORT}`);
    console.log(`[proxy]   /api/*  -> ${BACKEND.host}:${BACKEND.port}`);
    console.log(`[proxy]   /*      -> ${FRONTEND.host}:${FRONTEND.port}`);
});
