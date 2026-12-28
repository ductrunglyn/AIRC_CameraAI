#!/usr/bin/env node
/**
 * Bắn tải: mô phỏng N người dùng đồng thời, tăng dần cho tới khi hệ thống gãy.
 *
 * Vòng kín (closed-loop): mỗi "người dùng ảo" gửi một request, ĐỢI trả lời xong
 * mới gửi tiếp — giống người thật bấm chuột, khác với kiểu bắn thẳng tay hàng
 * nghìn request mỗi giây. Vòng kín cho ra con số đúng nghĩa "100 người cùng
 * dùng thì mỗi người chờ bao lâu".
 *
 * Dùng node:http với Agent riêng thay vì fetch: fetch của Node dùng chung một bể
 * kết nối có trần mặc định, nên bảo nó "1000 đồng thời" thì nó vẫn xếp hàng ở
 * 128 và số đo ra sai — đo được độ trễ của hàng đợi phía client chứ không phải
 * của máy chủ.
 *
 * Dùng:
 *   node scripts/do-tai-nang.js doc      # duyệt trang (chỉ đọc)
 *   node scripts/do-tai-nang.js login    # đăng nhập (bcrypt)
 *   node scripts/do-tai-nang.js hon-hop  # trộn như người dùng thật
 */

const http = require('http');

const HOST = process.env.LOAD_HOST || '127.0.0.1';
const PORT = Number(process.env.LOAD_PORT || 8081);
const KICH_BAN = process.argv[2] || 'doc';
const GIAY_MOI_MUC = Number(process.env.LOAD_SECONDS || 10);
const MUC = (process.env.LOAD_LEVELS || '10,50,100,250,500,1000').split(',').map(Number);

// Ngưỡng dừng sớm: quá nhiều lỗi thì không cần bắn tiếp, hệ thống đã gãy rồi.
const NGUONG_LOI = 0.5;

const DUYET = [
    { m: 'GET', p: '/api/person-appearances?page=1&limit=10' },
    { m: 'GET', p: '/api/videos?page=1&limit=10' },
    { m: 'GET', p: '/api/reports/persons?preset=last_24h&includeUnknown=true' },
    { m: 'GET', p: '/api/reports/severities?preset=last_24h' },
    { m: 'GET', p: '/api/cameras/dropdown' },
    { m: 'GET', p: '/api/people?page=1&limit=10' },
];

// Mật khẩu CỐ Ý SAI. Đường đi tốn kém nhất của đăng nhập là bcrypt.compare, và
// nó chạy y hệt dù mật khẩu đúng hay sai (miễn là tài khoản có thật). Dùng mật
// khẩu sai để đo đúng chi phí đó mà không tạo phiên, không ghi refresh token, và
// không cần biết mật khẩu thật.
const DANG_NHAP = { m: 'POST', p: '/api/auth/login', body: JSON.stringify({ username: 'admin', password: 'sai-mat-khau-co-y' }) };

function chonViec(kichBan, i) {
    if (kichBan === 'login') return DANG_NHAP;
    if (kichBan === 'doc') return DUYET[i % DUYET.length];
    // hỗn hợp: cứ 20 lượt duyệt thì có 1 lượt đăng nhập, giống lưu lượng thật.
    return i % 20 === 0 ? DANG_NHAP : DUYET[i % DUYET.length];
}

function goi(agent, viec, ip) {
    return new Promise((xong) => {
        const t = process.hrtime.bigint();
        const headers = viec.body
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(viec.body) }
            : {};
        // Mỗi người dùng ảo mang một địa chỉ IP riêng.
        //
        // Không có dòng này thì cả nghìn request đến từ cùng 127.0.0.1, và phần
        // giới hạn tần suất đăng nhập chặn hết từ lượt thứ 21 — số đo ra là tốc
        // độ trả về lỗi 429 (1ms), không phải năng lực đăng nhập. Đây cũng là
        // tình huống thật hơn: 100 NGƯỜI KHÁC NHAU cùng đăng nhập, chứ không
        // phải một người bấm 100 lần.
        if (ip) headers['X-Forwarded-For'] = ip;
        const opts = { host: HOST, port: PORT, path: viec.p, method: viec.m, agent, headers };
        const req = http.request(opts, (res) => {
            res.resume();
            res.on('end', () => xong({ ms: Number(process.hrtime.bigint() - t) / 1e6, code: res.statusCode }));
        });
        req.on('error', (e) => xong({ ms: Number(process.hrtime.bigint() - t) / 1e6, code: 0, err: e.code || e.message }));
        req.setTimeout(30000, () => { req.destroy(); });
        if (viec.body) req.write(viec.body);
        req.end();
    });
}

let _soThuTu = 0;

function pct(s, p) { return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : 0; }

async function chayMuc(n) {
    const agent = new http.Agent({ keepAlive: true, maxSockets: n, maxFreeSockets: n });
    const ms = [];
    const ma = {};
    const loi = {};
    let dem = 0;
    const het = Date.now() + GIAY_MOI_MUC * 1000;

    const nguoiDung = Array.from({ length: n }, async (_, k) => {
        let i = k;
        while (Date.now() < het) {
            // MỖI REQUEST một địa chỉ IP khác, không phải mỗi người dùng ảo.
            //
            // Vòng kín chạy 10 giây sinh ra hàng nghìn request; gán IP theo
            // người dùng ảo thì 10 người ảo chỉ có 10 IP, mỗi IP vượt hạn mức 20
            // sau chưa đầy một giây và toàn bộ phần còn lại là 429. Đo NĂNG LỰC
            // đăng nhập thì phải mô phỏng đúng thứ cần đo: rất nhiều NGƯỜI KHÁC
            // NHAU cùng đăng nhập, ví dụ cả hội trường mở máy lúc bắt đầu buổi
            // demo. Phần giới hạn tần suất được kiểm tra riêng, không trộn vào
            // phép đo này.
            const viec = chonViec(KICH_BAN, i++);
            // CHỈ gắn IP giả cho request đăng nhập. Gắn cho cả request đọc thì
            // phép so sánh trước/sau bị lệch: bản "trước" không gửi header này,
            // nên phần chênh lệch đo được lẫn cả chi phí phân tích header proxy
            // chứ không thuần là tác dụng của thay đổi.
            const ip = viec === DANG_NHAP
                ? (() => { const n = ++_soThuTu; return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${(n % 254) + 1}`; })()
                : null;
            const r = await goi(agent, viec, ip);
            ms.push(r.ms);
            dem++;
            if (r.err) loi[r.err] = (loi[r.err] || 0) + 1;
            else ma[r.code] = (ma[r.code] || 0) + 1;
        }
    });
    const t0 = Date.now();
    await Promise.all(nguoiDung);
    const giay = (Date.now() - t0) / 1000;
    agent.destroy();

    ms.sort((a, b) => a - b);
    // 401 là ĐÚNG cho kịch bản đăng nhập sai mật khẩu — không tính là lỗi.
    // 429 KHÔNG phải thành công. Bản trước đếm mọi mã dưới 500 là đạt, nên khi
    // giới hạn tần suất chặn hết thì bộ đo báo "5938 req/s, 0% lỗi" — thật ra là
    // tốc độ trả lỗi 429, nhanh gấp 350 lần vì chẳng làm gì cả.
    const biChan = ma['429'] || 0;
    const thanhCong = Object.entries(ma)
        .filter(([c]) => Number(c) < 500 && Number(c) !== 0 && Number(c) !== 429)
        .reduce((s, [, v]) => s + v, 0);
    const soLoi = dem - thanhCong;

    return {
        n, dem, giay, rps: dem / giay,
        p50: pct(ms, 50), p95: pct(ms, 95), p99: pct(ms, 99), max: ms[ms.length - 1] || 0,
        soLoi, tyLeLoi: dem ? soLoi / dem : 0,
        biChan, ma, loi,
    };
}

async function main() {
    console.log(`Kịch bản: ${KICH_BAN} | ${HOST}:${PORT} | mỗi mức ${GIAY_MOI_MUC}s\n`);
    console.log(`${'Người đồng thời'.padStart(15)} ${'req/s'.padStart(9)} ${'p50'.padStart(9)} ${'p95'.padStart(9)} ${'p99'.padStart(9)} ${'max'.padStart(9)} ${'lỗi'.padStart(8)}`);
    console.log('-'.repeat(78));

    for (const n of MUC) {
        const r = await chayMuc(n);
        console.log(
            `${String(n).padStart(15)} ${r.rps.toFixed(0).padStart(9)} ` +
            `${r.p50.toFixed(0).padStart(7)}ms ${r.p95.toFixed(0).padStart(7)}ms ` +
            `${r.p99.toFixed(0).padStart(7)}ms ${r.max.toFixed(0).padStart(7)}ms ` +
            `${(r.tyLeLoi * 100).toFixed(1).padStart(7)}%`
        );
        if (r.biChan) console.log(`                bị giới hạn tần suất chặn: ${r.biChan} lượt (429)`);
        if (Object.keys(r.loi).length) console.log(`                lỗi mạng: ${JSON.stringify(r.loi)}`);
        if (r.tyLeLoi > NGUONG_LOI) {
            console.log(`\n⛔ Dừng sớm: quá ${NGUONG_LOI * 100}% lỗi ở mức ${n} — hệ thống đã gãy.`);
            break;
        }
        // Cho máy chủ thở giữa hai mức, để mức sau không thừa hưởng hàng đợi của mức trước.
        await new Promise((r2) => setTimeout(r2, 3000));
    }
}

main().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
