#!/usr/bin/env node
/**
 * Cảnh báo khi camera phát hiện sự kiện nghiêm trọng.
 *
 * KHÁC với scripts/monitor.js: bộ kia canh sức khoẻ DỊCH VỤ (backend còn sống
 * không). Bộ này canh NỘI DUNG hệ thống nhìn thấy — ai xuất hiện, hành vi gì, mức
 * độ nghiêm trọng ra sao.
 *
 * Vì sao cần: hệ thống vốn đã gán đúng mức nghiêm trọng cho mỗi lượt xuất hiện
 * (bảng abnormalsettings ánh xạ vị trí + hành vi -> mức độ), nhưng kết quả chỉ
 * nằm im trong cơ sở dữ liệu chờ ai đó mở trang ra xem. Đó là khoảng cách giữa
 * "phần mềm ghi hình" và "hệ thống giám sát".
 *
 * Cách hoạt động: cứ POLL_SECONDS giây lại đọc các lượt xuất hiện MỚI có mức
 * nghiêm trọng đạt ngưỡng, gom lại thành một thông báo rồi gửi.
 *
 * Ba cơ chế chống làm phiền — thiếu chúng thì người nhận sẽ tắt thông báo trong
 * ngày đầu tiên và tính năng coi như không tồn tại:
 *   1. GOM NHÓM: một người đứng trước camera 30 giây sinh ra hàng chục lượt xuất
 *      hiện. Gom theo người + mức độ trong mỗi vòng, gửi một thông báo.
 *   2. THỜI GIAN NGUỘI: cùng một người + cùng mức độ thì không báo lại trong vòng
 *      COOLDOWN_MINUTES phút.
 *   3. TRẦN MỖI VÒNG: nhiều nhất MAX_PER_BATCH mục trong một thông báo; phần dư
 *      chỉ đếm số lượng.
 *
 * Cấu hình trong .tunnel/monitor.env:
 *   ALERT_MIN_SEVERITY_LEVEL   mức tối thiểu để báo (mặc định 3)
 *   ALERT_POLL_SECONDS         mặc định 60
 *   ALERT_COOLDOWN_MINUTES     mặc định 30
 *   ALERT_UNKNOWN_ONLY         "true" thì chỉ báo người lạ
 *
 * Chạy:  node scripts/event-alerts.js
 */

const path = require('path');
const fs = require('fs');
const channels = require('./alert-channels');

const ROOT = path.join(__dirname, '..');
const BE = path.join(ROOT, 'backend');
channels.loadEnv();

const { MongoClient } = require(path.join(BE, 'node_modules/mongodb'));

const POLL = Number(process.env.ALERT_POLL_SECONDS || 60) * 1000;
const MIN_LEVEL = Number(process.env.ALERT_MIN_SEVERITY_LEVEL || 3);
const COOLDOWN = Number(process.env.ALERT_COOLDOWN_MINUTES || 30) * 60 * 1000;
const MAX_PER_BATCH = Number(process.env.ALERT_MAX_PER_BATCH || 5);
const UNKNOWN_ONLY = process.env.ALERT_UNKNOWN_ONLY === 'true';
const LOG_FILE = path.join(ROOT, '.tunnel', 'event-alerts.log');
const STATE_FILE = path.join(ROOT, '.tunnel', 'event-alerts.state.json');

function stamp() {
    return new Date().toLocaleString('sv-SE').replace('T', ' ');
}

function log(line) {
    const entry = `[${stamp()}] ${line}\n`;
    process.stdout.write(entry);
    try { fs.appendFileSync(LOG_FILE, entry); } catch { /* stdout đã có */ }
}

// Ghi mốc đã xử lý ra đĩa: khởi động lại thì không bắn lại cảnh báo cũ, cũng
// không bỏ sót khoảng thời gian vừa chết.
function loadState() {
    try {
        return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    } catch {
        return { lastSeen: new Date().toISOString(), cooldowns: {} };
    }
}

function saveState(state) {
    try { fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2)); } catch { /* bỏ qua */ }
}

let client = null;
async function db() {
    if (!client) {
        client = new MongoClient(process.env.MONGO_DB_URL || 'mongodb://127.0.0.1:27017/TrienLamDB');
        await client.connect();
    }
    return client.db();
}

async function tick(state) {
    const database = await db();
    const since = new Date(state.lastSeen);
    const now = new Date();

    // Mức nghiêm trọng nằm LỒNG trong từng hành vi (`behaviors[].severity`), không
    // phải ở cấp trên của lượt xuất hiện — person-appearance.service.ts gán nó vào
    // đó khi tra bảng abnormalsettings theo cặp (hành vi, vị trí).
    const rows = await database
        .collection('personappearances')
        .find({
            created_at: { $gt: since, $lte: now },
            'behaviors.severity.level': { $gte: MIN_LEVEL },
        })
        .sort({ created_at: 1 })
        .limit(500)
        .toArray();

    state.lastSeen = now.toISOString();

    if (!rows.length) {
        saveState(state);
        return;
    }

    // --- gom nhóm theo người + mức độ ---
    const groups = new Map();
    for (const r of rows) {
        const name = r.person_info?.full_name || 'Không xác định';
        if (UNKNOWN_ONLY && name !== 'Unknown' && name !== 'Guest' && name !== 'Không xác định') continue;

        // Một lượt có thể mang nhiều hành vi với mức khác nhau; chỉ quan tâm hành
        // vi nghiêm trọng nhất đạt ngưỡng.
        const worst = (r.behaviors || [])
            .filter((b) => (b?.severity?.level ?? -1) >= MIN_LEVEL)
            .sort((a, b) => (b.severity?.level ?? 0) - (a.severity?.level ?? 0))[0];
        if (!worst) continue;

        const level = worst.severity?.level ?? 0;
        const key = `${name}|${level}`;
        if (!groups.has(key)) {
            groups.set(key, {
                name,
                level,
                severity: worst.severity?.severity_name || `mức ${level}`,
                behaviors: new Set(),
                count: 0,
                first: r.created_at,
                image: r.capture_image_url,
            });
        }
        const g = groups.get(key);
        g.count += 1;
        (r.behaviors || []).forEach((b) => {
            if ((b?.severity?.level ?? -1) >= MIN_LEVEL && b.behavior_name) g.behaviors.add(b.behavior_name);
        });
    }

    // --- lọc theo thời gian nguội ---
    const nowMs = now.getTime();
    const fresh = [];
    for (const [key, g] of groups) {
        const last = state.cooldowns[key] || 0;
        if (nowMs - last < COOLDOWN) continue;
        state.cooldowns[key] = nowMs;
        fresh.push(g);
    }

    // Dọn mốc nguội đã quá hạn để tệp trạng thái không phình vô hạn.
    for (const [k, t] of Object.entries(state.cooldowns)) {
        if (nowMs - t > COOLDOWN * 4) delete state.cooldowns[k];
    }
    saveState(state);

    if (!fresh.length) {
        log(`${rows.length} lượt đạt ngưỡng nhưng đang trong thời gian nguội — không báo lại`);
        return;
    }

    fresh.sort((a, b) => b.level - a.level);
    const shown = fresh.slice(0, MAX_PER_BATCH);
    const extra = fresh.length - shown.length;

    const lines = shown.map((g) => {
        const hanhVi = g.behaviors.size ? ` · ${[...g.behaviors].join(', ')}` : '';
        const lan = g.count > 1 ? ` (${g.count} lần)` : '';
        return `• [${g.severity}] ${g.name}${hanhVi}${lan} — ${new Date(g.first).toLocaleTimeString('vi-VN')}`;
    });
    if (extra > 0) lines.push(`• … và ${extra} trường hợp khác`);

    const topLevel = shown[0].severity;
    const subject = `SmartCamera — phát hiện ${topLevel}${fresh.length > 1 ? ` và ${fresh.length - 1} sự việc khác` : ''}`;
    const text = `${lines.join('\n')}\n\nThời điểm: ${stamp()}`;

    const html =
        `<div style="font-family:-apple-system,Segoe UI,sans-serif;line-height:1.6">` +
        `<h2 style="margin:0 0 12px">Phát hiện sự kiện nghiêm trọng</h2>` +
        `<table style="border-collapse:collapse;font-size:14px">` +
        `<tr style="background:#f2f2f2"><th style="text-align:left;padding:6px 10px">Mức độ</th>` +
        `<th style="text-align:left;padding:6px 10px">Người</th>` +
        `<th style="text-align:left;padding:6px 10px">Hành vi</th>` +
        `<th style="text-align:left;padding:6px 10px">Số lần</th></tr>` +
        shown
            .map(
                (g) =>
                    `<tr><td style="padding:6px 10px;border-top:1px solid #ddd"><b>${g.severity}</b></td>` +
                    `<td style="padding:6px 10px;border-top:1px solid #ddd">${g.name}</td>` +
                    `<td style="padding:6px 10px;border-top:1px solid #ddd">${[...g.behaviors].join(', ') || '—'}</td>` +
                    `<td style="padding:6px 10px;border-top:1px solid #ddd">${g.count}</td></tr>`
            )
            .join('') +
        `</table>` +
        (extra > 0 ? `<p>… và ${extra} trường hợp khác.</p>` : '') +
        (shown[0].image ? `<p><img src="${shown[0].image}" alt="" style="max-width:420px;border-radius:6px"></p>` : '') +
        `<p style="color:#666;font-size:12px">Thời điểm ${stamp()}</p></div>`;

    log(`BÁO ĐỘNG SỰ KIỆN: ${fresh.length} nhóm, mức cao nhất "${topLevel}"`);
    await channels.send({ subject, text, html, log });
}

(async () => {
    const state = loadState();
    const ch = channels.configured();
    log(
        `Bắt đầu canh sự kiện: mức >= ${MIN_LEVEL}, quét mỗi ${POLL / 1000}s, ` +
        `nguội ${COOLDOWN / 60000} phút. Kênh — email: ${ch.email ? 'bật' : 'tắt'}, ` +
        `Telegram: ${ch.telegram ? 'bật' : 'tắt'}.`
    );

    const run = async () => {
        try {
            await tick(state);
        } catch (e) {
            log(`LỖI vòng quét: ${e.message}`);
        }
    };

    await run();
    setInterval(run, POLL);
})();
