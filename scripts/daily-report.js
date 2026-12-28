#!/usr/bin/env node
/**
 * Mail báo cáo hằng ngày: hôm nay những ai đã đến, xuất hiện vào những khoảng
 * thời gian nào, kèm ảnh khuôn mặt đẹp và rõ nét nhất của từng người.
 *
 * Yêu cầu người dùng (21/10/2026): "hằng ngày cứ 4h30 là có mail gửi về… thấy rõ
 * cả tên, những khoảng thời gian xuất hiện và cả ảnh chụp đẹp nhất và rõ nét nhất".
 * Hai lần mỗi ngày (21/10/2026, giờ Việt Nam; mốc trong .tunnel/monitor.env):
 *   --session sang   lúc DAILY_REPORT_NOON (12:00): các lượt 00:00 – 12:00
 *   --session chieu  lúc DAILY_REPORT_END  (16:30): phần 1 chi tiết 12:00 – 16:30,
 *                    phần 2 tổng hợp cả ngày 00:00 – 16:30 (mỗi người một dòng gọn,
 *                    khoảng có mặt tách Sáng / Chiều)
 *   --session ngay   (gửi tay) cả ngày 00:00 – 24:00
 *   --session tuan   báo cáo THỐNG KÊ TUẦN (26/10/2026) — Chủ nhật 17:00, xem scripts/weekly-report.js
 * Một lượt thuộc buổi mà nó BẮT ĐẦU. scripts/ops.sh gọi `--if-due --session …`.
 *
 * Nội dung mỗi phần:
 *   - Nhân sự, Người cũ, Người lạ — mỗi người một dòng: ảnh, tên, các khoảng có
 *     mặt (lượt cách nhau ≤ DAILY_REPORT_GAP_MINUTES phút gộp thành một khoảng),
 *     lần đầu/lần cuối, số lượt, tổng thời gian, camera.
 *   - Không ai xuất hiện thì vẫn gửi: một ngày làm việc trắng thường là camera hỏng.
 *
 * Ảnh: máy AI chấm MỌI ảnh mặt trong ngày của người đó (POST /faces/best — cùng thang
 * điểm với trang Duyệt người lạ: độ tin × chính diện × cỡ mặt × độ nét) và chọn tấm
 * cao điểm nhất. Máy AI không trả lời thì lấy tấm có dung lượng lớn nhất (ảnh to và
 * nhiều chi tiết hơn). Nhân sự không có ảnh mặt nào trong ngày thì dùng ảnh hồ sơ.
 * Ảnh được NHÚNG vào mail (cid), không trỏ về Cloudinary: mở mail lúc nào cũng thấy.
 *
 *   node scripts/daily-report.js --preview [--date 2026-10-20]   # ghi .tunnel/daily-report-preview.html, không gửi
 *   node scripts/daily-report.js --send    [--date …] [--to a@b]  # gửi ngay
 *   node scripts/daily-report.js --if-due --session sang|chieu     # ops.sh: gửi nếu buổi đó hôm nay chưa gửi
 *
 * Thêm cho trang web "Báo cáo qua email" (backend gọi script này):
 *   --out <tệp>   nơi ghi bản xem trước (mặc định .tunnel/daily-report-preview.html)
 *   --by <tên>    ai bấm gửi — ghi vào lịch sử
 *   --json        dòng cuối in "KETQUA:{…}" để backend đọc kết quả
 * Mỗi lần gửi (tự động hay thủ công, thành công hay hỏng) ghi một dòng vào
 * .tunnel/daily-report-history.jsonl.
 *
 * Mã thoát (cho ops.sh): 0 xong/đã gửi rồi · 1 lỗi tạm thời, thử lại sau · 2 chưa cấu hình email.
 *
 * Cấu hình (.tunnel/monitor.env): như các cảnh báo khác (SMTP_USER, SMTP_PASS,
 * ALERT_EMAIL_TO), thêm DAILY_REPORT_TO nếu muốn gửi tới địa chỉ khác.
 */
const fs = require('fs');
const path = require('path');
const channels = require('./alert-channels');

const ROOT = path.join(__dirname, '..');
const BE = path.join(ROOT, 'backend');
channels.loadEnv();

const TZ = 'Asia/Ho_Chi_Minh';
const AI = process.env.AI_SERVER_URL || 'http://127.0.0.1:1102';
const GAP_MS = Number(process.env.DAILY_REPORT_GAP_MINUTES || 10) * 60 * 1000;
const MAX_STRANGERS = Number(process.env.DAILY_REPORT_MAX_STRANGERS || 24);
const MAX_PILLS = 12;
const STATE_FILE = path.join(ROOT, '.tunnel', 'daily-report.state.json');
const LOG_FILE = path.join(ROOT, '.tunnel', 'daily-report.log');
const PREVIEW_FILE = path.join(ROOT, '.tunnel', 'daily-report-preview.html');
const HISTORY_FILE = path.join(ROOT, '.tunnel', 'daily-report-history.jsonl');
const MA_GIU_CHO = ['UNKNOWN', 'GUEST'];

// Hai lần gửi mỗi ngày (yêu cầu 21/10/2026): 12:00 báo cáo buổi sáng; 16:30 báo cáo
// buổi chiều kèm tổng hợp cả ngày. Hai mốc đặt trong .tunnel/monitor.env, ops.sh và
// trang web đọc cùng chỗ đó.
const gioHopLe = (s, macDinh) => (/^\d{1,2}:\d{2}$/.test(String(s || '').trim()) ? String(s).trim() : macDinh);
const NOON = gioHopLe(process.env.DAILY_REPORT_NOON, '12:00');
const END = gioHopLe(process.env.DAILY_REPORT_END, '16:30');
const PHIEN = {
    sang: { ten: 'Buổi sáng', ngan: 'Sáng', tu: '00:00', den: NOON },
    chieu: { ten: 'Buổi chiều', ngan: 'Chiều', tu: NOON, den: END, tongHop: true },
    ngay: { ten: 'Cả ngày', ngan: '', tu: '00:00', den: '24:00' },
};

// ----------------------------------------------------------------- tiện ích thuần

const ngayHomNay = () => new Date().toLocaleDateString('sv-SE', { timeZone: TZ });
const hhmm = (hm) => (hm === '24:00' ? '24:00' : hm.padStart(5, '0'));
/** Mốc giờ "HH:MM" của ngày `ngay` (giờ Việt Nam) -> ms. "24:00" là 00:00 hôm sau. */
const moc = (ngay, hm) => {
    const [h, m] = hm.split(':').map(Number);
    return new Date(`${ngay}T00:00:00+07:00`).getTime() + (h * 60 + m) * 60000;
};
const gio = (d) => new Date(d).toLocaleTimeString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const thu = (ngay) =>
    new Date(`${ngay}T12:00:00+07:00`).toLocaleDateString('vi-VN', { timeZone: TZ, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

/** Gộp các lượt cách nhau ≤ gapMs thành khoảng có mặt. [{start,end}] -> [{start,end,count}] */
function gopKhoang(luot, gapMs = GAP_MS) {
    const ds = luot
        .map((l) => ({ start: new Date(l.start).getTime(), end: new Date(l.end || l.start).getTime() }))
        .map((l) => ({ start: l.start, end: Math.max(l.start, l.end) }))
        .sort((a, b) => a.start - b.start);
    const kq = [];
    for (const l of ds) {
        const cuoi = kq[kq.length - 1];
        if (cuoi && l.start - cuoi.end <= gapMs) {
            cuoi.end = Math.max(cuoi.end, l.end);
            cuoi.count += 1;
        } else {
            kq.push({ ...l, count: 1 });
        }
    }
    return kq;
}

/** "45 phút", "2 giờ 5 phút", "dưới 1 phút" */
function thoiLuong(ms) {
    if (ms < 60000) return 'dưới 1 phút';
    const phut = Math.round(ms / 60000);
    const h = Math.floor(phut / 60);
    const m = phut % 60;
    return h ? (m ? `${h} giờ ${m} phút` : `${h} giờ`) : `${m} phút`;
}

const NGUOI_CU = /^Nguoi\s+Cu\s+(\d+)$/i;
const NGUOI_LA = /^Stranger\s+(\d+)$/i;

/** Tên hiển thị — như frontend/modules/people/tenNguoi.ts (tên lưu không dấu cho cv2.putText). */
function hienTen(ten) {
    const s = String(ten || '').trim();
    let m = NGUOI_CU.exec(s);
    if (m) return `Người cũ ${m[1]}`;
    m = NGUOI_LA.exec(s);
    if (m) return `Người lạ ${m[1]}`;
    return s || 'Người lạ';
}

const loaiNguoi = (nguoi, laGiuCho) => (laGiuCho ? 'stranger' : NGUOI_CU.test(String(nguoi?.full_name || '').trim()) ? 'returning' : 'staff');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * Gom các lượt xuất hiện thành từng người.
 *   rows       — personappearances trong ngày
 *   nguoiTheoId — Map(String(_id) -> person)
 *   giuCho     — Set(String(_id)) của bản ghi giữ chỗ Unknown/Guest
 *   cameraCua  — (row) -> "CAM001 HUB-iMac" | null
 */
function gomNguoi(rows, nguoiTheoId, giuCho, cameraCua = () => null) {
    const theoKhoa = new Map();
    for (const r of rows) {
        const pid = r.person_id ? String(r.person_id) : '';
        const laGiuCho = !pid || giuCho.has(pid);
        const khoa = laGiuCho ? `s:${r.display_name || '?'}` : `p:${pid}`;
        if (!theoKhoa.has(khoa)) {
            const nguoi = laGiuCho ? null : nguoiTheoId.get(pid);
            const tenGoc = laGiuCho ? r.display_name : nguoi?.full_name || r.person_info?.full_name;
            theoKhoa.set(khoa, {
                key: khoa,
                person: nguoi || null,
                kind: loaiNguoi(nguoi || { full_name: tenGoc }, laGiuCho),
                name: hienTen(tenGoc),
                luot: [],
                urls: [],
                cameras: new Set(),
            });
        }
        const g = theoKhoa.get(khoa);
        const a = r.appearances || {};
        if (a.start_time) g.luot.push({ start: a.start_time, end: a.end_time });
        for (const u of r.face_image_urls || []) if (u) g.urls.push(u);
        const cam = cameraCua(r);
        if (cam) g.cameras.add(cam);
    }
    const ds = [...theoKhoa.values()].filter((g) => g.luot.length);
    for (const g of ds) {
        g.khoang = gopKhoang(g.luot);
        g.first = g.khoang[0].start;
        g.last = Math.max(...g.khoang.map((k) => k.end));
        g.total = g.khoang.reduce((s, k) => s + (k.end - k.start), 0);
        g.count = g.luot.length;
    }
    return ds.sort((a, b) => a.first - b.first);
}

// ----------------------------------------------------------------- dữ liệu

/** Danh mục dùng chung cho mọi phần của một bức mail: người, chức vụ, camera. */
async function napDanhMuc(db) {
    const people = await db.collection('people').find({}, { projection: { full_name: 1, person_code: 1, position_id: 1 } }).toArray();
    return {
        nguoiTheoId: new Map(people.map((p) => [String(p._id), p])),
        giuCho: new Set(people.filter((p) => MA_GIU_CHO.includes(String(p.person_code || '').toUpperCase())).map((p) => String(p._id))),
        chucVu: new Map((await db.collection('positions').find({}, { projection: { position_name: 1 } }).toArray()).map((p) => [String(p._id), p.position_name])),
        cameras: new Map((await db.collection('cameras').find({}, { projection: { camera_code: 1, camera_name: 1 } }).toArray()).map((c) => [String(c._id), c])),
    };
}

/** Mọi lượt xuất hiện BẮT ĐẦU trong [tuMs, denMs). Dùng chung cho mail ngày và mail tuần. */
const luotTrong = (db, tuMs, denMs) =>
    db
        .collection('personappearances')
        .find(
            { 'appearances.start_time': { $gte: new Date(tuMs), $lt: new Date(denMs) } },
            { projection: { person_id: 1, display_name: 1, face_image_urls: 1, video_id: 1, 'appearances.start_time': 1, 'appearances.end_time': 1, 'person_info.full_name': 1 } }
        )
        .toArray();

/** Camera của từng lượt: video -> camera_id -> tên HIỆN TẠI của camera (bản sao trong video có thể cũ). */
async function cameraTheoVideo(db, dm, rows) {
    const { ObjectId } = require(path.join(BE, 'node_modules/mongodb'));
    const videoIds = [...new Set(rows.map((r) => r.video_id).filter(Boolean).map(String))];
    const videos = await db.collection('videos').find({ _id: { $in: videoIds.map((id) => new ObjectId(id)) } }, { projection: { camera: 1 } }).toArray();
    return new Map(
        videos.map((v) => {
            const c = dm.cameras.get(String(v.camera?.camera_id)) || v.camera || {};
            return [String(v._id), [c.camera_code, c.camera_name].filter(Boolean).join(' ')];
        })
    );
}

/** Một phần của mail: mọi lượt BẮT ĐẦU trong [tu, den) của ngày đó, gom theo người, kèm ảnh. */
async function lapPhan(db, dm, ngay, tu, den, kieu, ten) {
    const tuMs = moc(ngay, tu);
    const denMs = moc(ngay, den);
    const rows = await luotTrong(db, tuMs, denMs);
    const camTheoVideo = await cameraTheoVideo(db, dm, rows);
    const ds = gomNguoi(rows, dm.nguoiTheoId, dm.giuCho, (r) => camTheoVideo.get(String(r.video_id)) || null);
    for (const g of ds) {
        if (g.person) {
            g.code = g.person.person_code;
            g.position = dm.chucVu.get(String(g.person.position_id)) || '';
        }
    }
    await chonAnh(ds, db);

    // Nhãn khoảng giờ: khoảng đã qua hết thì ghi đúng mốc, đang dở (gửi tay giữa buổi)
    // thì ghi tới giờ hiện tại.
    const xong = denMs <= Date.now();
    return { kieu, ten, tuNhan: hhmm(tu), denNhan: xong ? hhmm(den) : gio(Date.now()), tongLuot: rows.length, ds };
}

/** Báo cáo một buổi: { ngay, phien, phan: [chi tiết buổi, (tổng hợp cả ngày)] }. */
async function lapBaoCao(ngay, phien = 'ngay') {
    const p = PHIEN[phien];
    if (!p) throw new Error(`Buổi không hợp lệ: ${phien} (sang | chieu | ngay)`);
    const { MongoClient } = require(path.join(BE, 'node_modules/mongodb'));
    const client = new MongoClient(process.env.MONGO_DB_URL || 'mongodb://127.0.0.1:27017/TrienLamDB');
    await client.connect();
    try {
        const db = client.db();
        const dm = await napDanhMuc(db);
        const phan = [await lapPhan(db, dm, ngay, p.tu, p.den, 'chi_tiet', p.ten)];
        if (p.tongHop) phan.push(await lapPhan(db, dm, ngay, '00:00', p.den, 'tong_hop', 'Tổng hợp cả ngày'));
        return { ngay, phien, phan };
    } finally {
        await client.close();
    }
}

// Một bức mail có thể cần cùng một ảnh hai lần (phần buổi chiều và phần tổng hợp):
// chỉ tải một lần.
const anhDaTai = new Map();
async function taiAnh(url) {
    if (anhDaTai.has(url)) return anhDaTai.get(url);
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    anhDaTai.set(url, b);
    return b;
}

/** Chọn ảnh đẹp nhất cho từng người, tải về để nhúng vào mail. */
async function chonAnh(ds, db) {
    const nhom = Object.fromEntries(ds.filter((g) => g.urls.length).map((g) => [g.key, [...new Set(g.urls)]]));
    let tot = {};
    if (Object.keys(nhom).length) {
        try {
            const r = await fetch(`${AI}/faces/best`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ groups: nhom }),
                signal: AbortSignal.timeout(180000),
            });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            tot = (await r.json()).results || {};
        } catch (e) {
            ghiLog(`máy AI không chấm được ảnh (${e.message}) — chọn ảnh có dung lượng lớn nhất`);
        }
    }

    for (const g of ds) {
        try {
            if (tot[g.key]?.url) {
                g.photoUrl = tot[g.key].url;
                g.photo = await taiAnh(g.photoUrl);
            } else if (g.urls.length) {
                // Dự phòng: tấm nặng nhất thường là tấm to và nhiều chi tiết nhất.
                for (const u of [...new Set(g.urls)].slice(0, 15)) {
                    const b = await taiAnh(u).catch(() => null);
                    if (b && (!g.photo || b.length > g.photo.length)) [g.photo, g.photoUrl] = [b, u];
                }
            } else if (g.person) {
                const anh = await db.collection('images').find({ person_id: String(g.person._id) }).sort({ version: -1, created_at: -1 }).limit(1).next();
                if (anh?.image_url) {
                    g.photoUrl = anh.image_url;
                    g.photo = await taiAnh(anh.image_url);
                    g.photoProfile = true;
                }
            }
        } catch (e) {
            ghiLog(`không tải được ảnh của ${g.name}: ${e.message}`);
        }
    }
}

// ----------------------------------------------------------------- hiển thị

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const C = { tim: '#7c3aed', timNhat: '#f5f3ff', timDam: '#5b21b6', chu: '#1f2937', phu: '#6b7280', vien: '#ececf1', nen: '#f4f4f7', cam: '#b45309', camNhat: '#fffbeb' };

const khoangGio = (k) => `${gio(k.start)}${gio(k.end) !== gio(k.start) ? ` – ${gio(k.end)}` : ''}`;
const nhanPhan = (ph) => `${ph.tuNhan} – ${ph.denNhan}`;

function o(g, srcAnh, rong) {
    if (g.photo) {
        return `<img src="${srcAnh(g)}" width="${rong}" alt="${esc(g.name)}" style="display:block;width:${rong}px;height:auto;border-radius:${rong > 60 ? 10 : 8}px;border:1px solid ${C.vien}">`;
    }
    const chu = esc(g.name.split(/\s+/).slice(-1)[0]?.[0] || '?');
    const cao = Math.round(rong * 1.15);
    return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="${rong}" height="${cao}" align="center" style="width:${rong}px;height:${cao}px;background:${C.nen};border-radius:8px;color:${C.phu};font:600 ${Math.round(rong * 0.32)}px ${FONT}">${chu}</td></tr></table>`;
}

function dongNguoi(g, srcAnh) {
    const khoang = g.khoang.slice(0, MAX_PILLS)
        .map((k) => `<span style="display:inline-block;padding:3px 10px;margin:0 6px 6px 0;background:${C.timNhat};color:${C.timDam};border-radius:999px;font-size:13px;white-space:nowrap">${khoangGio(k)}</span>`)
        .join('');
    const them = g.khoang.length > MAX_PILLS ? `<span style="font-size:12px;color:${C.phu}">+${g.khoang.length - MAX_PILLS} khoảng nữa</span>` : '';
    const phu = [g.code, g.position].filter(Boolean).map(esc).join(' · ');
    const chiTiet = [
        `Lần đầu <b>${gio(g.first)}</b>`,
        `lần cuối <b>${gio(g.last)}</b>`,
        `${g.count} lượt`,
        `khoảng ${thoiLuong(g.total)}`,
        g.cameras.size ? esc([...g.cameras].join(', ')) : '',
    ].filter(Boolean).join(' · ');
    return `<tr><td style="padding:16px 28px;border-top:1px solid ${C.vien}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="96" valign="top" style="width:96px">${o(g, srcAnh, 88)}${g.photoProfile ? `<div style="font-size:11px;color:${C.phu};margin-top:4px">ảnh hồ sơ</div>` : ''}</td>
<td valign="top" style="padding-left:16px">
<div style="font-size:16px;font-weight:600;color:${C.chu}">${esc(g.name)}</div>
${phu ? `<div style="font-size:12px;color:${C.phu};margin-top:2px">${phu}</div>` : ''}
<div style="margin-top:10px">${khoang}${them}</div>
<div style="font-size:12px;color:${C.phu};margin-top:2px;line-height:1.6">${chiTiet}</div>
</td></tr></table></td></tr>`;
}

/** Dòng gọn cho phần tổng hợp cả ngày: khoảng có mặt tách Sáng / Chiều. */
function dongTomTat(g, srcAnh, trua) {
    const ghep = (ks) => ks.slice(0, 8).map(khoangGio).join(', ') + (ks.length > 8 ? ` +${ks.length - 8}` : '');
    const sang = g.khoang.filter((k) => k.start < trua);
    const chieu = g.khoang.filter((k) => k.start >= trua);
    const buoi = [sang.length && `<b style="color:${C.chu};font-weight:600">Sáng</b> ${ghep(sang)}`, chieu.length && `<b style="color:${C.chu};font-weight:600">Chiều</b> ${ghep(chieu)}`].filter(Boolean).join('<br>');
    return `<tr><td style="padding:10px 28px;border-top:1px solid ${C.vien}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="56" valign="top" style="width:56px">${o(g, srcAnh, 48)}</td>
<td valign="top" style="padding-left:12px;font-size:13px;line-height:1.55;color:${C.phu}">
<div style="font-size:14px;font-weight:600;color:${C.chu}">${esc(g.name)}${g.code ? `<span style="font-size:12px;font-weight:400;color:${C.phu}"> · ${esc(g.code)}</span>` : ''}</div>
<div>${buoi}</div>
<div style="font-size:12px">${gio(g.first)} → ${gio(g.last)} · ${g.count} lượt · khoảng ${thoiLuong(g.total)}</div>
</td></tr></table></td></tr>`;
}

function luoiNguoiLa(ds, srcAnh, { cot = 3, rong = 88 } = {}) {
    // 3 cột ảnh 88 px (4 cột là ~450 px, tràn màn hình điện thoại 390 px); phần tổng hợp 4 cột ảnh 56 px.
    const hien = ds.slice(0, MAX_STRANGERS);
    const hang = [];
    for (let i = 0; i < hien.length; i += cot) hang.push(hien.slice(i, i + cot));
    const w = `${Math.floor(100 / cot)}%`;
    const dong = hang
        .map(
            (h) =>
                `<tr>${h
                    .map(
                        (g) => `<td width="${w}" valign="top" align="center" style="padding:10px 4px">${o(g, srcAnh, rong)}
<div style="font-size:${rong > 60 ? 13 : 12}px;font-weight:600;color:${C.chu};margin-top:6px">${esc(g.name)}</div>
<div style="font-size:${rong > 60 ? 12 : 11}px;color:${C.phu}">${gio(g.first)}${gio(g.last) !== gio(g.first) ? ` – ${gio(g.last)}` : ''}${g.count > 1 ? ` · ${g.count} lượt` : ''}</div></td>`
                    )
                    .join('')}${`<td width="${w}"></td>`.repeat(cot - h.length)}</tr>`
        )
        .join('');
    const con = ds.length - hien.length;
    return `<tr><td style="padding:6px 22px 14px;border-top:1px solid ${C.vien}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dong}</table>
${con > 0 ? `<div style="font-size:12px;color:${C.phu};padding:0 6px">… và ${con} người lạ khác — xem trang Lịch sử xuất hiện.</div>` : ''}</td></tr>`;
}

const tieuDeMuc = (ten, n, ghiChu = '') =>
    `<tr><td style="padding:22px 28px 8px"><span style="font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.phu}">${ten} · ${n}</span>${ghiChu ? `<span style="font-size:12px;color:${C.phu}"> — ${ghiChu}</span>` : ''}</td></tr>`;

const theoLoai = (ph) => ({
    nhanSu: ph.ds.filter((g) => g.kind === 'staff'),
    nguoiCu: ph.ds.filter((g) => g.kind === 'returning'),
    nguoiLa: ph.ds.filter((g) => g.kind === 'stranger'),
});

function vePhan(ph, srcAnh, trua) {
    const { nhanSu, nguoiCu, nguoiLa } = theoLoai(ph);
    const o3 = (so, nhan, mau) =>
        `<td width="33%" align="center" style="padding:14px 6px;background:${C.nen};border-radius:10px"><div style="font-size:26px;font-weight:700;color:${mau}">${so}</div><div style="font-size:12px;color:${C.phu};margin-top:2px">${nhan}</div></td>`;
    const som = nhanSu[0];
    let s = `<tr><td style="padding:16px 22px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="6"><tr>
${o3(nhanSu.length, 'Nhân sự', C.tim)}${o3(nguoiCu.length, 'Người cũ', C.tim)}${o3(nguoiLa.length, 'Người lạ', C.cam)}
</tr></table>
<div style="font-size:13px;color:${C.phu};padding:8px 6px 0">${ph.tongLuot} lượt xuất hiện${som ? ` · Đến sớm nhất: <b style="color:${C.chu}">${esc(som.name)}</b> lúc ${gio(som.first)}` : ''}</div>
</td></tr>`;

    if (!ph.ds.length) {
        return s + `<tr><td style="padding:20px 28px 24px;font-size:15px;color:${C.chu}">Không ghi nhận ai xuất hiện trong khoảng ${nhanPhan(ph)}.<br><span style="color:${C.phu};font-size:13px">Nếu có người làm việc trong khoảng này, hãy kiểm tra camera và máy AI còn chạy không.</span></td></tr>`;
    }
    if (ph.kieu === 'tong_hop') {
        const quen = [...nhanSu, ...nguoiCu];
        if (quen.length) s += tieuDeMuc('Nhân sự & người cũ', quen.length) + quen.map((g) => dongTomTat(g, srcAnh, trua)).join('');
        if (nguoiLa.length) s += tieuDeMuc('Người lạ', nguoiLa.length) + luoiNguoiLa(nguoiLa, srcAnh, { cot: 4, rong: 56 });
        return s;
    }
    if (nhanSu.length) s += tieuDeMuc('Nhân sự', nhanSu.length) + nhanSu.map((g) => dongNguoi(g, srcAnh)).join('');
    if (nguoiCu.length) s += tieuDeMuc('Người cũ', nguoiCu.length, 'người lạ đã được duyệt vào nhận diện') + nguoiCu.map((g) => dongNguoi(g, srcAnh)).join('');
    if (nguoiLa.length) s += tieuDeMuc('Người lạ', nguoiLa.length, 'chưa có trong hệ thống') + luoiNguoiLa(nguoiLa, srcAnh);
    return s;
}

function veMail(bc, srcAnh) {
    const p = PHIEN[bc.phien] || PHIEN.ngay;
    const dau = bc.phan[0];
    const phuDe = bc.phien === 'chieu' ? `Buổi chiều ${nhanPhan(dau)} · kèm tổng hợp cả ngày` : bc.phien === 'sang' ? `Buổi sáng · ${nhanPhan(dau)}` : `Từ ${nhanPhan(dau)}`;
    const trua = moc(bc.ngay, NOON);
    const nhieu = bc.phan.length > 1;
    const than = bc.phan
        .map(
            (ph, i) =>
                (nhieu
                    ? `<tr><td style="padding:${i ? 30 : 22}px 28px 0"><div style="border-left:4px solid ${C.tim};padding:2px 0 2px 12px"><div style="font-size:16px;font-weight:700;color:${C.timDam}">${i + 1}. ${esc(ph.ten)}</div><div style="font-size:13px;color:${C.phu}">${nhanPhan(ph)}</div></div></td></tr>`
                    : '') + vePhan(ph, srcAnh, trua)
        )
        .join('');

    return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Báo cáo xuất hiện ${esc(bc.ngay)}</title></head>
<body style="margin:0;padding:0;background:${C.nen}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.nen}"><tr><td align="center" style="padding:20px 8px">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;font-family:${FONT};color:${C.chu}">
<tr><td style="padding:26px 28px;background:${C.tim};color:#ffffff">
<div style="font-size:13px;opacity:.85">SmartCamera · Báo cáo xuất hiện${p.ngan ? ` ${p.ten.toLowerCase()}` : ' hằng ngày'}</div>
<div style="font-size:23px;font-weight:700;margin-top:4px">${esc(thu(bc.ngay))}</div>
<div style="font-size:13px;opacity:.85;margin-top:4px">${phuDe}</div>
</td></tr>
${than}
<tr><td style="padding:20px 28px;background:${C.nen};font-size:12px;color:${C.phu};line-height:1.6">Ảnh là tấm rõ nét và chính diện nhất trong khoảng thời gian của từng phần. Các lượt cách nhau dưới ${Math.round(GAP_MS / 60000)} phút được gộp thành một khoảng; một lượt tính vào buổi mà nó bắt đầu.<br>Chi tiết từng lượt và video: trang Lịch sử xuất hiện.</td></tr>
</table></td></tr></table></body></html>`;
}

function veVanBan(bc) {
    const dong = [`Báo cáo xuất hiện ${thu(bc.ngay)}`, ''];
    for (const ph of bc.phan) {
        dong.push(`== ${ph.ten.toUpperCase()} (${nhanPhan(ph)}) — ${ph.tongLuot} lượt ==`);
        for (const [loai, ten] of [['staff', 'NHÂN SỰ'], ['returning', 'NGƯỜI CŨ'], ['stranger', 'NGƯỜI LẠ']]) {
            const ds = ph.ds.filter((g) => g.kind === loai);
            if (!ds.length) continue;
            dong.push(`${ten} (${ds.length})`);
            for (const g of ds) dong.push(`- ${g.name}: ${g.khoang.map((k) => `${gio(k.start)}–${gio(k.end)}`).join(', ')} (${g.count} lượt)`);
        }
        if (!ph.ds.length) dong.push('Không ghi nhận ai xuất hiện.');
        dong.push('');
    }
    return dong.join('\n');
}

function tieuDe(bc) {
    const [d, m, y] = [bc.ngay.slice(8), bc.ngay.slice(5, 7), bc.ngay.slice(0, 4)];
    const dem = (ph) => {
        const n = (k) => ph.ds.filter((g) => g.kind === k).length;
        return [n('staff') && `${n('staff')} nhân sự`, n('returning') && `${n('returning')} người cũ`, n('stranger') && `${n('stranger')} người lạ`].filter(Boolean).join(', ') || 'không ghi nhận ai xuất hiện';
    };
    const buoi = { sang: 'Sáng ', chieu: 'Chiều ' }[bc.phien] || '';
    const tongHop = bc.phan[1] ? ` · cả ngày ${bc.phan[1].ds.length} người` : '';
    return `SmartCamera · ${buoi}${d}/${m}/${y}: ${dem(bc.phan[0])}${tongHop}`;
}

// ----------------------------------------------------------------- chạy

function ghiLog(dong) {
    const s = `[${new Date().toLocaleString('sv-SE', { timeZone: TZ })}] ${dong}\n`;
    process.stdout.write(s);
    try { fs.appendFileSync(LOG_FILE, s); } catch { /* đã in ra stdout */ }
}

const docTrangThai = () => { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; } };

function thamSo(ten) {
    const i = process.argv.indexOf(ten);
    return i > 0 ? process.argv[i + 1] : undefined;
}

function ghiLichSu(dong) {
    try { fs.appendFileSync(HISTORY_FILE, JSON.stringify({ at: new Date().toISOString(), ...dong }) + '\n'); } catch { /* đã có trong log */ }
}

let ketQua = {};
const inKetQua = () => process.argv.includes('--json') && console.log(`KETQUA:${JSON.stringify(ketQua)}`);

/**
 * Lập một bức mail: { moTa, tieuDe, html(srcAnh), text, nhom (có ảnh), dem, lichSu, khoa }.
 * Mail ngày (sang | chieu | ngay) và mail tuần (tuan) đi chung mọi bước sau đó.
 */
async function lapMail(ngay, phien) {
    if (phien === 'tuan') {
        const W = require('./weekly-report');
        const bc = await W.lapBaoCaoTuan(ngay);
        return {
            moTa: `báo cáo tuần ${bc.thu2} – ${bc.chuNhat}`,
            tieuDe: W.tieuDeTuan(bc),
            html: (src) => W.veMailTuan(bc, src),
            text: W.veVanBanTuan(bc),
            nhom: W.nhomCoAnh(bc),
            dem: { staff: bc.dem.staff, returning: bc.dem.returning, strangers: bc.dem.stranger, appearances: bc.tongLuot, week: { from: bc.thu2, to: bc.chuNhat } },
            lichSu: { date: bc.thu2, week_end: bc.chuNhat },
            khoa: { week: bc.thu2 },
            log: `${bc.dem.staff} nhân sự, ${bc.dem.returning} người cũ, ${bc.dem.stranger} người lạ, ${bc.tongLuot} lượt`,
        };
    }
    const bc = await lapBaoCao(ngay, phien);
    const dau = bc.phan[0];
    const dem = (ph, k) => ph.ds.filter((g) => g.kind === k).length;
    return {
        moTa: `báo cáo ${PHIEN[phien].ten.toLowerCase()} ${ngay}`,
        tieuDe: tieuDe(bc),
        html: (src) => veMail(bc, src),
        text: veVanBan(bc),
        nhom: bc.phan.flatMap((ph) => ph.ds.filter((g) => g.photo)),
        dem: {
            staff: dem(dau, 'staff'),
            returning: dem(dau, 'returning'),
            strangers: dem(dau, 'stranger'),
            appearances: dau.tongLuot,
            ...(bc.phan[1] ? { day: { people: bc.phan[1].ds.length, appearances: bc.phan[1].tongLuot } } : {}),
        },
        lichSu: { date: ngay },
        khoa: { date: ngay },
        log: bc.phan.map((ph) => `${ph.ten} ${ph.ds.length} người (${ph.tongLuot} lượt)`).join(' · '),
    };
}

async function main() {
    const xemTruoc = process.argv.includes('--preview');
    const ganToi = process.argv.includes('--if-due');
    const guiNgay = process.argv.includes('--send');
    if (!xemTruoc && !ganToi && !guiNgay) {
        console.log('Dùng: --preview | --send | --if-due   [--session sang|chieu|ngay|tuan] [--date YYYY-MM-DD] [--to địa chỉ] [--out tệp] [--by tên] [--json]');
        return 0;
    }
    // --if-due không ghi buổi là lời gọi của ops.sh bản cũ (một lần/ngày lúc 16:30) -> buổi chiều.
    const phien = thamSo('--session') || (ganToi ? 'chieu' : 'ngay');
    const laTuan = phien === 'tuan';
    if (!PHIEN[phien] && !laTuan) throw new Error(`Buổi không hợp lệ: ${phien} (sang | chieu | ngay | tuan)`);
    let ngay = ganToi ? ngayHomNay() : thamSo('--date') || ngayHomNay();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay)) throw new Error(`Ngày không hợp lệ: ${ngay}`);
    const nguoiGui = ganToi ? 'tự động' : thamSo('--by') || 'dòng lệnh';
    ketQua = { ok: false, date: ngay, session: phien };

    const trangThai = docTrangThai();
    if (ganToi && laTuan) {
        // Mail tuần: tự tính tuần nào đến hạn (đúng hôm/giờ hẹn, hoặc gửi bù 1–2 ngày sau).
        const W = require('./weekly-report');
        const han = W.tuanDenHan(Date.now(), W.cauHinhTuan());
        if (!han) return 0;
        if (trangThai.tuan?.week === han.thu2) {
            ghiLog(`báo cáo tuần ${han.thu2} đã gửi rồi — bỏ qua`);
            return 0;
        }
        ngay = han.ngay;
        ketQua.date = han.thu2;
    } else if (ganToi) {
        // Tệp trạng thái bản cũ chỉ có { lastSent } — đó là mail 16:30, tức buổi chiều.
        const daGui = trangThai[phien]?.date || (phien === 'chieu' ? trangThai.lastSent : undefined);
        if (daGui === ngay) {
            ghiLog(`báo cáo ${PHIEN[phien].ten.toLowerCase()} ${ngay} đã gửi rồi — bỏ qua`);
            return 0;
        }
    }

    const m = await lapMail(ngay, phien);
    // Ảnh nhúng: mỗi URL một tệp, dù cùng một người xuất hiện ở nhiều phần.
    const anh = new Map();
    for (const g of m.nhom) if (!anh.has(g.photoUrl)) anh.set(g.photoUrl, { buf: g.photo, cid: `anh-${anh.size}@smartcamera` });
    Object.assign(ketQua, { ...m.lichSu, subject: m.tieuDe, ...m.dem, photos: anh.size });
    ghiLog(`${m.moTa}: ${m.log}, ${anh.size} ảnh`);

    // Bản xem trước luôn được ghi: ảnh nhúng dạng data URI để mở thẳng trong trình duyệt.
    const tepXem = thamSo('--out') || PREVIEW_FILE;
    fs.writeFileSync(tepXem, m.html((g) => `data:image/jpeg;base64,${g.photo.toString('base64')}`));
    if (xemTruoc) {
        ketQua.ok = true;
        console.log(`Tiêu đề: ${m.tieuDe}\nĐã ghi bản xem trước: ${tepXem}`);
        return 0;
    }

    // Mail tuần có thể gửi cho danh sách riêng (WEEKLY_REPORT_TO), không có thì như mail ngày.
    const toi = thamSo('--to') || (laTuan && process.env.WEEKLY_REPORT_TO) || process.env.DAILY_REPORT_TO || process.env.ALERT_EMAIL_TO || '';
    try {
        const kq = await channels.sendEmail({
            to: toi || undefined,
            subject: m.tieuDe,
            text: m.text,
            html: m.html((g) => `cid:${anh.get(g.photoUrl).cid}`),
            attachments: [...anh.values()].map((a, i) => ({ filename: `mat-${i + 1}.jpg`, content: a.buf, cid: a.cid, contentDisposition: 'inline' })),
        });
        ketQua = { ...ketQua, ok: true, to: kq.accepted || [], rejected: kq.rejected || [] };
        ghiLog(`đã gửi ${m.moTa} tới ${(kq.accepted || []).join(', ')} (${nguoiGui})`);
        ghiLichSu({ ...m.lichSu, session: phien, by: nguoiGui, ok: true, to: kq.accepted || [], subject: m.tieuDe });
    } catch (e) {
        ketQua = { ...ketQua, ok: false, error: e.message, code: e.code || null };
        ghiLog(`KHÔNG gửi được ${m.moTa} (${nguoiGui}): ${e.message}`);
        ghiLichSu({ ...m.lichSu, session: phien, by: nguoiGui, ok: false, to: toi.split(',').map((x) => x.trim()).filter(Boolean), error: e.message });
        return e.code === 'NOT_CONFIGURED' ? 2 : 1;
    }
    // Chỉ lần gửi THEO LỊCH mới đánh dấu: gửi thử bằng --send không được làm mất mail tự động.
    if (ganToi) {
        const moi = { ...docTrangThai(), [phien]: { ...m.khoa, at: new Date().toISOString() } };
        delete moi.lastSent;
        delete moi.at;
        fs.writeFileSync(STATE_FILE, JSON.stringify(moi, null, 2));
    }
    return 0;
}

// Xuất TRƯỚC khi chạy main(): mail tuần (weekly-report.js) require ngược lại file này
// ngay trong main(), lúc đó module.exports phải đủ rồi.
module.exports = {
    gopKhoang, thoiLuong, hienTen, gomNguoi, veMail, veVanBan, tieuDe, lapBaoCao, moc, PHIEN,
    // dùng lại cho mail thống kê tuần (scripts/weekly-report.js)
    BE, TZ, GAP_MS, C, FONT, esc, gio, gioHopLe, o, tieuDeMuc, ghiLog, napDanhMuc, luotTrong, cameraTheoVideo, chonAnh,
};

if (require.main === module) {
    main()
        .then((code) => {
            inKetQua();
            process.exit(code);
        })
        .catch((e) => {
            ghiLog(`LỖI báo cáo: ${e.stack || e.message}`);
            ketQua = { ...ketQua, ok: false, error: e.message };
            inKetQua();
            process.exit(1);
        });
}
