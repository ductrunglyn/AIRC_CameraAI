/**
 * Các kênh gửi cảnh báo, dùng chung cho hai loại cảnh báo khác nhau:
 *
 *   1. Sức khoẻ dịch vụ  (scripts/monitor.js)   — backend chết, mô hình không nạp được
 *   2. Sự kiện nghiêm trọng (scripts/event-alerts.js) — camera phát hiện sự cố
 *
 * Hai loại này phục vụ hai mục đích khác hẳn nhau nhưng đi chung đường gửi, nên
 * tách phần gửi ra đây thay vì chép hai lần.
 *
 * Cấu hình trong .tunnel/monitor.env:
 *   ALERT_EMAIL_TO        địa chỉ nhận (bắt buộc nếu muốn gửi mail)
 *   ALERT_EMAIL_FROM      địa chỉ gửi, mặc định bằng SMTP_USER
 *   SMTP_HOST             mặc định smtp.gmail.com
 *   SMTP_PORT             mặc định 587
 *   SMTP_USER             tài khoản SMTP
 *   SMTP_PASS             MẬT KHẨU ỨNG DỤNG của Gmail, không phải mật khẩu tài khoản
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
 *   ALERT_WEBHOOK_URL
 */

const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BE = path.join(ROOT, 'backend');

/** Nạp .tunnel/monitor.env vào process.env, không đè biến đã có sẵn. */
function loadEnv() {
    const file = path.join(ROOT, '.tunnel', 'monitor.env');
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
}

let transporter = null;
function mailer() {
    if (transporter !== null) return transporter;
    const { SMTP_USER, SMTP_PASS, ALERT_EMAIL_TO } = process.env;
    if (!SMTP_USER || !SMTP_PASS || !ALERT_EMAIL_TO) {
        transporter = false;
        return transporter;
    }
    const nodemailer = require(path.join(BE, 'node_modules/nodemailer'));
    transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT || 587) === 465,
        // Google hiển thị mật khẩu ứng dụng thành 4 nhóm cách nhau ("abcd efgh ijkl mnop");
        // dán nguyên cả dấu cách là chuyện thường. Mật khẩu ứng dụng không chứa dấu cách.
        auth: { user: SMTP_USER, pass: SMTP_PASS.replace(/\s+/g, '') },
    });
    return transporter;
}

/**
 * Gửi một cảnh báo qua mọi kênh đã cấu hình.
 * Không kênh nào được phép làm hỏng kênh khác, nên mỗi kênh bọc try/catch riêng.
 */
async function send({ subject, text, html, log = () => {} }) {
    const tasks = [];

    const mail = mailer();
    if (mail) {
        tasks.push(
            mail
                .sendMail({
                    from: process.env.ALERT_EMAIL_FROM || process.env.SMTP_USER,
                    to: process.env.ALERT_EMAIL_TO,
                    subject,
                    text,
                    html: html || undefined,
                })
                .then(() => log(`  đã gửi email tới ${process.env.ALERT_EMAIL_TO}`))
                .catch((e) => log(`  LỖI gửi email: ${e.message}`))
        );
    }

    const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
    if (token && chat) {
        tasks.push(
            fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chat_id: chat, text: `${subject}\n\n${text}` }),
            })
                .then(() => log('  đã gửi Telegram'))
                .catch((e) => log(`  LỖI gửi Telegram: ${e.message}`))
        );
    }

    if (process.env.ALERT_WEBHOOK_URL) {
        tasks.push(
            fetch(process.env.ALERT_WEBHOOK_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ source: 'SmartCamera', subject, text, at: new Date().toISOString() }),
            }).catch((e) => log(`  LỖI gọi webhook: ${e.message}`))
        );
    }

    // Thông báo ngay trên máy — hữu ích khi người vận hành đang ngồi đó.
    execFile('/usr/bin/osascript', ['-e', `display notification ${JSON.stringify(text.slice(0, 200))} with title ${JSON.stringify(subject)}`], () => {});

    await Promise.all(tasks);
}

/**
 * Gửi MỘT email (chỉ email, không qua Telegram/webhook), có thể kèm ảnh nhúng.
 * Dùng cho báo cáo hằng ngày (scripts/daily-report.js): báo cáo cần ảnh khuôn mặt,
 * hai kênh kia không mang được.
 *
 *   attachments: [{ filename, content: Buffer, cid }]  — trong html dùng src="cid:<cid>"
 *   to: mặc định ALERT_EMAIL_TO
 *
 * Ném lỗi nếu chưa cấu hình hoặc gửi hỏng — người gọi tự quyết thử lại hay không.
 */
async function sendEmail({ to, subject, text, html, attachments }) {
    const mail = mailer();
    if (!mail) throw Object.assign(new Error('Chưa cấu hình email (SMTP_USER, SMTP_PASS, ALERT_EMAIL_TO trong .tunnel/monitor.env)'), { code: 'NOT_CONFIGURED' });
    return mail.sendMail({
        from: process.env.ALERT_EMAIL_FROM || process.env.SMTP_USER,
        to: to || process.env.ALERT_EMAIL_TO,
        subject,
        text,
        html,
        attachments,
    });
}

function configured() {
    return {
        email: Boolean(mailer()),
        telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
        webhook: Boolean(process.env.ALERT_WEBHOOK_URL),
    };
}

module.exports = { loadEnv, send, sendEmail, configured };
