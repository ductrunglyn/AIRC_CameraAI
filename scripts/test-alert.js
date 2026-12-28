#!/usr/bin/env node
/**
 * Gửi một cảnh báo thử qua mọi kênh đã cấu hình.
 *
 * Dùng sau khi điền SMTP_USER và SMTP_PASS vào .tunnel/monitor.env, để biết chắc
 * đường gửi thông suốt trước khi trông cậy vào nó lúc có sự cố thật.
 *
 * Chạy:  node scripts/test-alert.js
 */

const channels = require('./alert-channels');
channels.loadEnv();

const log = (s) => console.log(s);
const ch = channels.configured();

console.log('Kênh đang bật:');
console.log(`  email    : ${ch.email ? 'CÓ -> ' + process.env.ALERT_EMAIL_TO : 'chưa cấu hình'}`);
console.log(`  Telegram : ${ch.telegram ? 'CÓ' : 'chưa cấu hình'}`);
console.log(`  webhook  : ${ch.webhook ? 'CÓ' : 'chưa cấu hình'}`);
console.log('');

if (!ch.email && !ch.telegram && !ch.webhook) {
    console.log('Chưa có kênh nào. Điền SMTP_USER và SMTP_PASS vào .tunnel/monitor.env.');
    console.log('Với Gmail, SMTP_PASS phải là "Mật khẩu ứng dụng" 16 ký tự:');
    console.log('  https://myaccount.google.com/apppasswords');
    process.exit(1);
}

channels
    .send({
        subject: 'SmartCamera — cảnh báo thử',
        text:
            'Đây là cảnh báo thử. Nhận được thư này nghĩa là đường gửi đã thông.\n\n' +
            `Thời điểm: ${new Date().toLocaleString('vi-VN')}\n` +
            `Máy chủ: ${require('os').hostname()}`,
        html:
            '<div style="font-family:-apple-system,Segoe UI,sans-serif;line-height:1.6">' +
            '<h2 style="margin:0 0 12px">Cảnh báo thử</h2>' +
            '<p>Nhận được thư này nghĩa là đường gửi cảnh báo đã thông.</p>' +
            '<p>Từ giờ bạn sẽ nhận được thư khi:</p>' +
            '<ul><li>Một dịch vụ ngừng phản hồi hoặc hồi phục</li>' +
            '<li>Camera phát hiện sự kiện đạt mức nghiêm trọng đã đặt</li></ul>' +
            `<p style="color:#666;font-size:12px">${new Date().toLocaleString('vi-VN')}</p></div>`,
        log,
    })
    .then(() => {
        console.log('\nĐã gửi xong. Kiểm tra hộp thư (kể cả mục Spam ở lần đầu).');
        process.exit(0);
    })
    .catch((e) => {
        console.error('LỖI:', e.message);
        process.exit(1);
    });
