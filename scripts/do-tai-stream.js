#!/usr/bin/env node
/**
 * Bắn tải luồng hình: N người cùng XEM camera trực tiếp một lúc.
 *
 * Khác hẳn bắn tải API. Một request API sống vài mili giây rồi trả kết nối lại;
 * một người xem stream GIỮ kết nối mở suốt thời gian xem và hút băng thông liên
 * tục. Nên thứ cần đo cũng khác:
 *
 *   · mỗi người xem còn nhận đủ khung hình không, hay tụt dần khi đông
 *   · tổng băng thông máy chủ phải đẩy ra
 *   · có ai KHÔNG nhận được khung nào không (kết nối mở nhưng hình không tới)
 *
 * Dùng:  node scripts/do-tai-stream.js [số_người] [số_giây]
 */

const http = require('http');

const HOST = process.env.LOAD_HOST || '127.0.0.1';
const PORT = Number(process.env.LOAD_PORT || 8081);
const DUONG = process.env.LOAD_PATH || '/api/cameras/stream';
const SO_NGUOI = Number(process.argv[2] || 50);
const GIAY = Number(process.argv[3] || 15);

function motNguoiXem(agent, het) {
    return new Promise((xong) => {
        const t0 = process.hrtime.bigint();
        let khung = 0, bytes = 0, msKhungDau = null, duoi = 0, loi = null;

        const req = http.request({ host: HOST, port: PORT, path: DUONG, agent }, (res) => {
            if (res.statusCode !== 200) {
                loi = 'HTTP ' + res.statusCode;
                res.resume();
                return;
            }
            res.on('data', (b) => {
                bytes += b.length;
                for (let i = 0; i < b.length; i++) {
                    const truoc = i === 0 ? duoi : b[i - 1];
                    if (truoc === 0xff && b[i] === 0xd8) {
                        khung++;
                        if (msKhungDau === null) msKhungDau = Number(process.hrtime.bigint() - t0) / 1e6;
                    }
                }
                duoi = b[b.length - 1];
            });
        });
        req.on('error', (e) => { loi = loi || (e.code || e.message); });
        req.end();

        setTimeout(() => {
            req.destroy();
            xong({ khung, bytes, msKhungDau, loi, giay: Number(process.hrtime.bigint() - t0) / 1e9 });
        }, het);
    });
}

function pct(s, p) { return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : 0; }

async function main() {
    console.log(`${SO_NGUOI} người cùng xem ${DUONG} trong ${GIAY}s\n`);
    const agent = new http.Agent({ keepAlive: false, maxSockets: SO_NGUOI + 10 });

    const t0 = Date.now();
    const ket = await Promise.all(Array.from({ length: SO_NGUOI }, () => motNguoiXem(agent, GIAY * 1000)));
    const tong = (Date.now() - t0) / 1000;
    agent.destroy();

    const hong = ket.filter((k) => k.loi && k.khung === 0);
    const khongCoHinh = ket.filter((k) => !k.loi && k.khung === 0);
    const tot = ket.filter((k) => k.khung > 0);

    const fps = tot.map((k) => k.khung / k.giay).sort((a, b) => a - b);
    const dau = tot.map((k) => k.msKhungDau).sort((a, b) => a - b);
    const tongBytes = ket.reduce((s, k) => s + k.bytes, 0);

    console.log(`Người xem nhận được hình : ${tot.length}/${SO_NGUOI}`);
    if (khongCoHinh.length) console.log(`  ⚠️ kết nối được nhưng KHÔNG có khung nào: ${khongCoHinh.length}`);
    if (hong.length) {
        const gom = {};
        hong.forEach((h) => (gom[h.loi] = (gom[h.loi] || 0) + 1));
        console.log(`  ⚠️ hỏng hẳn: ${hong.length} — ${JSON.stringify(gom)}`);
    }
    console.log(`Nhịp khung mỗi người     : p50 ${pct(fps, 50).toFixed(1)} fps | thấp nhất ${(fps[0] || 0).toFixed(1)} | cao nhất ${(fps[fps.length - 1] || 0).toFixed(1)}`);
    console.log(`Khung đầu tiên           : p50 ${pct(dau, 50).toFixed(0)}ms | p95 ${pct(dau, 95).toFixed(0)}ms | lâu nhất ${(dau[dau.length - 1] || 0).toFixed(0)}ms`);
    console.log(`Băng thông tổng          : ${(tongBytes / 1024 / 1024 / tong).toFixed(1)} MB/s  (${(tongBytes / 1024 / 1024).toFixed(0)} MB trong ${tong.toFixed(0)}s)`);
}

main().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
