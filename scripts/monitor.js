#!/usr/bin/env node
/**
 * Giám sát sức khoẻ ba dịch vụ và báo động khi có thay đổi trạng thái.
 *
 * Vì sao cần: ngày 14-15/8 backend sập ba lần, cả ba lần đều do người dùng phát
 * hiện khi thấy trang trắng. Không có gì báo, không có gì ghi lại. Bộ này biến
 * "khách hàng phát hiện sự cố trước" thành "hệ thống tự báo trong vòng một phút".
 *
 * Nguyên tắc thiết kế:
 *   - CHỈ báo khi TRẠNG THÁI ĐỔI (khoẻ -> chết, chết -> khoẻ). Báo mỗi vòng thì
 *     người nhận sẽ tắt thông báo sau nửa ngày, và thế là mất luôn tác dụng.
 *   - Phải hỏng liên tiếp FAILURES_BEFORE_ALERT lần mới coi là chết. Một lần
 *     timeout đơn lẻ trong lúc dịch vụ đang khởi động lại không phải sự cố.
 *   - Kênh báo cấu hình được, nhưng LUÔN ghi ra tệp. Không cấu hình Telegram thì
 *     vẫn có nhật ký sự cố để tra sau.
 *
 * Cấu hình qua biến môi trường (đặt trong .tunnel/monitor.env hoặc môi trường):
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   bật báo qua Telegram
 *   ALERT_WEBHOOK_URL                      POST JSON tới địa chỉ bất kỳ
 *   MONITOR_INTERVAL_SEC                   mặc định 30
 *   FAILURES_BEFORE_ALERT                  mặc định 2
 *
 * Chạy:  node scripts/monitor.js
 */

const fs = require('fs');
const path = require('path');
const channels = require('./alert-channels');

const ROOT = path.join(__dirname, '..');
channels.loadEnv();

const INTERVAL = Number(process.env.MONITOR_INTERVAL_SEC || 30) * 1000;
const FAILURES_BEFORE_ALERT = Number(process.env.FAILURES_BEFORE_ALERT || 2);
const LOG_FILE = path.join(ROOT, '.tunnel', 'monitor.log');

const SERVICES = [
    { name: 'backend', url: 'http://127.0.0.1:8081/api/health', timeout: 8000 },
    { name: 'AI', url: 'http://127.0.0.1:1102/health', timeout: 8000 },
    { name: 'frontend', url: 'http://127.0.0.1:3001/healthz', timeout: 8000 },
];

// name -> { up: bool|null, consecutiveFailures: int, lastDetail: string }
const state = new Map(SERVICES.map((s) => [s.name, { up: null, fails: 0, detail: '' }]));

function stamp() {
    return new Date().toLocaleString('sv-SE').replace('T', ' ');
}

function log(line) {
    const entry = `[${stamp()}] ${line}\n`;
    process.stdout.write(entry);
    try {
        fs.appendFileSync(LOG_FILE, entry);
    } catch {
        /* không ghi được thì thôi, stdout đã có */
    }
}

async function probe(service) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), service.timeout);
    try {
        // redirect: 'manual' là bắt buộc. Mặc định fetch ĐI THEO chuyển hướng, nên
        // một endpoint sức khoẻ bị middleware đá 307 sang trang đăng nhập sẽ trả
        // về 200 và giám sát báo "khoẻ" trong khi dịch vụ có thể đã hỏng. Đã bắt
        // được đúng trường hợp này lúc thử: /healthz bị chuyển hướng sang /guest.
        const res = await fetch(service.url, { signal: controller.signal, redirect: 'manual' });
        if (res.status >= 300 && res.status < 400) {
            return { ok: false, detail: `bị chuyển hướng ${res.status} -> ${res.headers.get('location') || '?'}` };
        }
        // 503 nghĩa là dịch vụ tự báo mình hỏng (vd. mô hình AI nạp thất bại) —
        // đó là thông tin quý, không phải lỗi mạng.
        if (!res.ok) {
            let why = `HTTP ${res.status}`;
            try {
                const body = await res.json();
                const broken = Object.entries(body.checks || {})
                    .filter(([, v]) => !v.ok)
                    .map(([k, v]) => `${k}=${v.detail}`)
                    .join(', ');
                if (broken) why += ` (${broken})`;
            } catch {
                /* thân không phải JSON */
            }
            return { ok: false, detail: why };
        }
        return { ok: true, detail: 'ok' };
    } catch (e) {
        return { ok: false, detail: e.name === 'AbortError' ? `quá ${service.timeout / 1000}s không trả lời` : e.message };
    } finally {
        clearTimeout(timer);
    }
}

async function notify(text) {
    log(`BÁO ĐỘNG: ${text}`);
    await channels.send({
        subject: `SmartCamera — ${text}`,
        text: `${text}\n\nThời điểm: ${stamp()}\nMáy chủ: ${require('os').hostname()}`,
        log,
    });
}

async function tick() {
    for (const service of SERVICES) {
        const result = await probe(service);
        const s = state.get(service.name);

        if (result.ok) {
            if (s.up === false) {
                await notify(`${service.name} đã HỒI PHỤC`);
            } else if (s.up === null) {
                log(`${service.name}: khoẻ`);
            }
            s.up = true;
            s.fails = 0;
        } else {
            s.fails += 1;
            s.detail = result.detail;
            // Chỉ báo đúng một lần, tại thời điểm vượt ngưỡng.
            if (s.fails === FAILURES_BEFORE_ALERT && s.up !== false) {
                s.up = false;
                await notify(`${service.name} KHÔNG PHẢN HỒI — ${result.detail}`);
            } else if (s.fails < FAILURES_BEFORE_ALERT) {
                log(`${service.name}: hỏng lần ${s.fails}/${FAILURES_BEFORE_ALERT} — ${result.detail}`);
            }
        }
    }
}

const ch = channels.configured();
log(`Bắt đầu giám sát ${SERVICES.length} dịch vụ, mỗi ${INTERVAL / 1000}s. ` +
    `Kênh báo — email: ${ch.email ? 'bật' : 'tắt'}, ` +
    `Telegram: ${ch.telegram ? 'bật' : 'tắt'}, webhook: ${ch.webhook ? 'bật' : 'tắt'}.`);

tick();
setInterval(tick, INTERVAL);
