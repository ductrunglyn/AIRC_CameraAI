#!/usr/bin/env node
/**
 * Đo độ trễ các endpoint Backend, tuần tự rồi đồng thời.
 *
 * Đo HAI chế độ vì chúng trả lời hai câu khác nhau:
 *   · tuần tự  -> một người dùng thấy trang tải nhanh hay chậm
 *   · đồng thời -> nhiều người xem cùng lúc thì có sập/chậm dồn không
 *
 * Bỏ vài lượt đầu (làm nóng): lượt đầu tiên vào một route Express còn phải nạp
 * module, dựng kết nối Mongo, biên dịch truy vấn — tính vào trung vị thì con số
 * ra sai lệch hẳn so với lúc chạy thật.
 *
 * Dùng:  node scripts/do-hieu-nang-api.js [số_lượt] [số_đồng_thời]
 */

const GOC = process.env.API_BASE || 'http://127.0.0.1:8081/api';
const LUOT = Number(process.argv[2] || 30);
const DONG_THOI = Number(process.argv[3] || 20);
const LAM_NONG = 3;

const DIEM = [
    ['Danh sách lịch sử xuất hiện', '/person-appearances?page=1&limit=10'],
    ['Lịch sử — trang sâu (50)', '/person-appearances?page=50&limit=10'],
    ['Danh sách video', '/videos?page=1&limit=10'],
    ['Danh sách người', '/people?page=1&limit=10'],
    ['Báo cáo: người (24h)', '/reports/persons?preset=last_24h&includeUnknown=true'],
    ['Báo cáo: mức nghiêm trọng', '/reports/severities?preset=last_24h'],
    ['Báo cáo: camera (gọi sang AI)', '/reports/cameras'],
    ['Dropdown camera', '/cameras/dropdown'],
    ['Kho ảnh (limit=1000)', '/images?limit=1000'],
    ['Health', '/health'],
];

function thongKe(ms) {
    const s = [...ms].sort((a, b) => a - b);
    const q = (p) => s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
    return {
        p50: q(50), p95: q(95), min: s[0], max: s[s.length - 1],
        tb: s.reduce((a, b) => a + b, 0) / s.length,
    };
}

async function goi(duong) {
    const t = process.hrtime.bigint();
    let ok = true, bytes = 0;
    try {
        const r = await fetch(GOC + duong);
        const body = await r.arrayBuffer();
        bytes = body.byteLength;
        ok = r.ok;
    } catch {
        ok = false;
    }
    return { ms: Number(process.hrtime.bigint() - t) / 1e6, ok, bytes };
}

async function main() {
    console.log(`Đo ${GOC} — ${LUOT} lượt tuần tự, rồi ${DONG_THOI} lượt đồng thời\n`);
    console.log(`${'Endpoint'.padEnd(32)} ${'p50'.padStart(8)} ${'p95'.padStart(8)} ${'max'.padStart(8)} ${'KB'.padStart(7)}  ${'p50 khi ' + DONG_THOI + ' đồng thời'}`);
    console.log('-'.repeat(92));

    for (const [ten, duong] of DIEM) {
        for (let i = 0; i < LAM_NONG; i++) await goi(duong);

        const tuanTu = [];
        let bytes = 0, hong = 0;
        for (let i = 0; i < LUOT; i++) {
            const r = await goi(duong);
            tuanTu.push(r.ms);
            bytes = r.bytes;
            if (!r.ok) hong++;
        }
        const a = thongKe(tuanTu);

        const dt = await Promise.all(Array.from({ length: DONG_THOI }, () => goi(duong)));
        const b = thongKe(dt.map((x) => x.ms));
        hong += dt.filter((x) => !x.ok).length;

        console.log(
            `${ten.padEnd(32)} ${a.p50.toFixed(1).padStart(7)}ms ${a.p95.toFixed(1).padStart(7)}ms ` +
            `${a.max.toFixed(1).padStart(7)}ms ${(bytes / 1024).toFixed(1).padStart(7)}  ` +
            `${b.p50.toFixed(1).padStart(8)}ms (x${(b.p50 / Math.max(a.p50, 0.001)).toFixed(1)})` +
            (hong ? `  ⚠️ ${hong} lượt lỗi` : '')
        );
    }
}

main().catch((e) => { console.error('LỖI:', e.message || e); process.exit(1); });
