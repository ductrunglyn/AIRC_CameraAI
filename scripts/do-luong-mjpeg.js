#!/usr/bin/env node
/**
 * Đo luồng hình trực tiếp (MJPEG): thực nhận bao nhiêu khung/giây, bao nhiêu băng
 * thông, và bao lâu thì thấy khung ĐẦU TIÊN.
 *
 * "Khung đầu tiên" là con số người xem cảm nhận rõ nhất — nó chính là khoảng
 * trống trắng sau khi bấm chuyển camera. Đo riêng vì nó không liên quan gì tới
 * fps sau đó: một luồng 25 fps mà 4 giây mới ra hình vẫn bị chê là "không vào
 * được camera".
 *
 * Đếm khung bằng cách dò dấu bắt đầu ảnh JPEG (FF D8) trong luồng byte, không
 * dựa vào ranh giới multipart — mỗi máy chủ đặt tên ranh giới một kiểu.
 *
 * Dùng:  node scripts/do-luong-mjpeg.js <url> [số_giây]
 */

const URL_ = process.argv[2] || 'http://127.0.0.1:8081/api/cameras/stream';
const GIAY = Number(process.argv[3] || 10);

async function main() {
    console.log(`Đo ${GIAY}s: ${URL_}\n`);
    const batDau = process.hrtime.bigint();
    const ctl = new AbortController();
    const hen = setTimeout(() => ctl.abort(), GIAY * 1000 + 3000);

    let res;
    try {
        res = await fetch(URL_, { signal: ctl.signal });
    } catch (e) {
        console.error('Không kết nối được:', e.message);
        process.exit(1);
    }
    if (!res.ok) {
        console.error(`Máy chủ trả về ${res.status}`);
        process.exit(1);
    }

    const reader = res.body.getReader();
    let bytes = 0, khung = 0, msKhungDau = null;
    const moc = [];
    const het = Date.now() + GIAY * 1000;
    let duoi = 0; // byte cuối của lô trước, để bắt dấu FF D8 nằm vắt qua hai lô

    while (Date.now() < het) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        for (let i = 0; i < value.length; i++) {
            const truoc = i === 0 ? duoi : value[i - 1];
            if (truoc === 0xff && value[i] === 0xd8) {
                khung++;
                const ms = Number(process.hrtime.bigint() - batDau) / 1e6;
                if (msKhungDau === null) msKhungDau = ms;
                moc.push(ms);
            }
        }
        duoi = value[value.length - 1];
    }
    ctl.abort();
    clearTimeout(hen);

    const tong = Number(process.hrtime.bigint() - batDau) / 1e6 / 1000;
    console.log(`Khung đầu tiên sau      : ${msKhungDau === null ? 'KHÔNG CÓ KHUNG NÀO' : msKhungDau.toFixed(0) + ' ms'}`);
    console.log(`Số khung nhận được      : ${khung} trong ${tong.toFixed(1)}s`);
    console.log(`Nhịp khung thực tế      : ${(khung / tong).toFixed(1)} fps`);
    console.log(`Băng thông              : ${(bytes / 1024 / 1024 / tong).toFixed(2)} MB/s (${(bytes / 1024 / khung || 0).toFixed(0)} KB mỗi khung)`);

    // Độ đều nhịp: khung hình đến cách quãng đều hay giật cục.
    if (moc.length > 3) {
        const khoang = moc.slice(1).map((m, i) => m - moc[i]).sort((a, b) => a - b);
        const p50 = khoang[Math.floor(khoang.length / 2)];
        const p95 = khoang[Math.floor(khoang.length * 0.95)];
        console.log(`Khoảng cách giữa 2 khung: p50 ${p50.toFixed(0)}ms | p95 ${p95.toFixed(0)}ms | lớn nhất ${khoang[khoang.length - 1].toFixed(0)}ms`);
    }
}

main().catch((e) => { if (e.name !== 'AbortError') { console.error('LỖI:', e.message); process.exit(1); } });
