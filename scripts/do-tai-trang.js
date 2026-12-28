#!/usr/bin/env node
/**
 * Đo thời gian tải trang thật bằng Chrome ở chế độ headless, qua giao thức CDP.
 *
 * Vì sao không dùng curl: curl chỉ đo thời gian tải HTML. Trang này là Next.js,
 * phần lớn thời gian nằm ở tải + chạy JavaScript rồi mới vẽ ra hình. curl trả về
 * 200 trong 20 ms cho một trang mà người dùng phải chờ 3 giây mới thấy gì.
 *
 * Cần Node >= 20 chạy kèm --experimental-websocket (WebSocket có sẵn, không cần
 * thư viện ngoài).
 *
 * Dùng:  node --experimental-websocket scripts/do-tai-trang.js <url> [số_lượt]
 */

const { spawn } = require('child_process');
const http = require('http');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL_ = process.argv[2];
const LUOT = Number(process.argv[3] || 3);
const CONG = 9333;

if (!URL_) { console.error('Thiếu URL'); process.exit(1); }

const doi = (ms) => new Promise((r) => setTimeout(r, ms));

function layJSON(duong) {
    return new Promise((ok, hong) => {
        http.get({ host: '127.0.0.1', port: CONG, path: duong }, (res) => {
            let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { hong(e); } });
        }).on('error', hong);
    });
}

async function main() {
    const chrome = spawn(CHROME, [
        '--headless=new', `--remote-debugging-port=${CONG}`,
        '--no-first-run', '--no-default-browser-check',
        '--user-data-dir=/tmp/chrome-do-tai-trang',
        '--window-size=1440,900', 'about:blank',
    ], { stdio: 'ignore' });

    // Chờ Chrome mở cổng gỡ lỗi.
    let ban;
    for (let i = 0; i < 40; i++) {
        try { ban = await layJSON('/json/list'); break; } catch { await doi(250); }
    }
    if (!ban) { chrome.kill(); console.error('Chrome không mở được cổng gỡ lỗi'); process.exit(1); }

    const ket = [];
    for (let lan = 0; lan < LUOT; lan++) {
        // Dùng lại tab sẵn có. KHÔNG gọi /json/new: Chrome mới chỉ nhận PUT cho
        // endpoint đó và trả về một câu tiếng Anh chứ không phải JSON, nên chỗ
        // này từng đổ với "Unexpected token 'U'".
        const tab = (await layJSON('/json/list')).find((t) => t.type === 'page');
        const ws = new WebSocket(tab.webSocketDebuggerUrl);
        await new Promise((r) => (ws.onopen = r));

        let id = 0;
        const cho = new Map();
        ws.onmessage = (e) => {
            const m = JSON.parse(e.data);
            if (m.id && cho.has(m.id)) { cho.get(m.id)(m.result); cho.delete(m.id); }
        };
        const goi = (method, params = {}) => new Promise((r) => { const n = ++id; cho.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });

        await goi('Page.enable');
        await goi('Network.enable');
        // Xoá cache để đo lượt tải LẦN ĐẦU — đó là trải nghiệm của người mới vào.
        await goi('Network.clearBrowserCache');
        await goi('Page.navigate', { url: URL_ });
        await doi(6000);

        const r = await goi('Runtime.evaluate', {
            expression: `(() => {
                const n = performance.getEntriesByType('navigation')[0] || {};
                const paint = performance.getEntriesByType('paint');
                const fcp = (paint.find(p => p.name === 'first-contentful-paint') || {}).startTime;
                const res = performance.getEntriesByType('resource');
                return JSON.stringify({
                    ttfb: Math.round(n.responseStart || 0),
                    domContentLoaded: Math.round(n.domContentLoadedEventEnd || 0),
                    load: Math.round(n.loadEventEnd || 0),
                    fcp: Math.round(fcp || 0),
                    soTaiNguyen: res.length,
                    tongKB: Math.round(res.reduce((s, x) => s + (x.transferSize || 0), 0) / 1024),
                });
            })()`,
            returnByValue: true,
        });
        ket.push(JSON.parse(r.result.value));
        ws.close();
    }

    chrome.kill();

    const tv = (k) => { const s = ket.map((x) => x[k]).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
    console.log(`  TTFB (byte đầu tiên)   : ${tv('ttfb')} ms`);
    console.log(`  FCP (thấy nội dung)    : ${tv('fcp')} ms`);
    console.log(`  DOMContentLoaded       : ${tv('domContentLoaded')} ms`);
    console.log(`  Load xong hoàn toàn    : ${tv('load')} ms`);
    console.log(`  Tài nguyên             : ${tv('soTaiNguyen')} tệp, ${tv('tongKB')} KB`);
}

main().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
