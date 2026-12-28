/**
 * Mail báo cáo THỐNG KÊ TUẦN — yêu cầu người dùng 26/10/2026: "thêm tính năng gửi
 * báo cáo thống kê theo tuần và gửi vào Chủ nhật hàng tuần".
 *
 * Không phải script chạy riêng: scripts/daily-report.js gọi vào đây khi
 * `--session tuan`, nên mail tuần đi chung đường gửi, lịch sử, trạng thái và trang
 * web "Báo cáo qua email" với mail hằng ngày.
 *
 *   node scripts/daily-report.js --preview --session tuan [--date 2026-10-22]   # tuần chứa ngày đó
 *   node scripts/daily-report.js --send    --session tuan [--date …] [--to …]
 *   node scripts/daily-report.js --if-due  --session tuan                       # ops.sh
 *
 * Tuần = Thứ Hai 00:00 → Chủ nhật 24:00 (giờ Việt Nam). Gửi tự động vào ngày
 * WEEKLY_REPORT_DAY (0 = Chủ nhật … 6 = Thứ Bảy, mặc định 0) lúc WEEKLY_REPORT_TIME
 * (mặc định 17:00 — sau mail buổi chiều 16:30), số liệu tính tới lúc gửi. Máy tắt
 * đúng hôm đó thì 1–2 ngày sau gửi bù trọn tuần. Người nhận: WEEKLY_REPORT_TO, không
 * có thì DAILY_REPORT_TO. Tất cả trong .tunnel/monitor.env.
 *
 * Nội dung:
 *   - Tổng quan: số nhân sự / người cũ / người lạ khác nhau và số lượt, đặt cạnh
 *     CÙNG KỲ tuần trước (Thứ Hai 00:00 → cùng thứ, cùng giờ) cho công bằng khi tuần
 *     này chưa hết.
 *   - Theo ngày: mỗi ngày một thanh — bao nhiêu người, bao nhiêu lượt.
 *   - Nhân sự / người cũ: chấm công tuần — ngày nào có mặt, giờ đến và giờ về trung
 *     bình (lần thấy đầu/cuối mỗi ngày có mặt), tổng thời gian.
 *   - Người lạ: người lạ quay lại nhiều ngày lên đầu — với an ninh, đó là điều đáng
 *     xem nhất trong tuần.
 *   - Theo camera: số lượt và số người mỗi camera.
 */
const path = require('path');
const R = require('./daily-report');

const NGAY_MS = 86400000;
const LECH_VN = 7 * 3600000;
const MAX_NGUOI_LA = Number(process.env.WEEKLY_REPORT_MAX_STRANGERS || 12);
// Một nhân sự có thể có vài trăm ảnh mặt trong tuần; máy AI chỉ cần một mẫu rải đều.
const MAX_ANH_MOI_NGUOI = 40;
const THU_NGAN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const THU_DAI = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

// ----------------------------------------------------------------- ngày tháng (giờ VN)

/** Thứ của một ngày "YYYY-MM-DD" theo lịch: 0 = Chủ nhật … 6 = Thứ Bảy. */
const thuCua = (ngay) => new Date(`${ngay}T12:00:00Z`).getUTCDay();
const congNgay = (ngay, n) => new Date(Date.parse(`${ngay}T12:00:00Z`) + n * NGAY_MS).toISOString().slice(0, 10);
/** Thứ Hai của tuần chứa ngày đó. */
const dauTuan = (ngay) => congNgay(ngay, -((thuCua(ngay) + 6) % 7));
/** Mốc ms -> "YYYY-MM-DD" theo giờ Việt Nam. */
const ngayVN = (ms) => new Date(ms + LECH_VN).toISOString().slice(0, 10);
const phutTrongNgay = (ms) => ((ms + LECH_VN) % NGAY_MS) / 60000;
const hhmm = (phut) => {
    const p = Math.round(phut);
    return `${String(Math.floor(p / 60)).padStart(2, '0')}:${String(p % 60).padStart(2, '0')}`;
};
const dm = (ngay) => `${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`;
const dmy = (ngay) => `${dm(ngay)}/${ngay.slice(0, 4)}`;

// ----------------------------------------------------------------- lịch gửi

function cauHinhTuan(env = process.env) {
    const d = String(env.WEEKLY_REPORT_DAY ?? '').trim();
    return { thu: /^[0-6]$/.test(d) ? Number(d) : 0, gio: R.gioHopLe(env.WEEKLY_REPORT_TIME, '17:00') };
}

/**
 * Tuần nào đến hạn gửi tại thời điểm `now` (ms): mốc gửi gần nhất (ngày `thu`, giờ
 * `gio`) đã qua và mới qua tối đa 2 ngày — máy tắt đúng hôm đó thì vẫn gửi bù.
 * -> { ngay: ngày gửi theo lịch, thu2: Thứ Hai của tuần đó } | null
 */
function tuanDenHan(now, { thu, gio }) {
    const homNay = ngayVN(now);
    for (let lui = 0; lui <= 2; lui++) {
        const d = congNgay(homNay, -lui);
        if (thuCua(d) !== thu) continue;
        // Đúng hôm gửi mà chưa tới giờ: chưa đến hạn (tuần trước đã đến hạn từ 7 ngày trước).
        return R.moc(d, gio) <= now ? { ngay: d, thu2: dauTuan(d) } : null;
    }
    return null;
}

// ----------------------------------------------------------------- thống kê

/** Mỗi ngày có mặt của một người: lần thấy đầu, lần thấy cuối, số lượt; kèm trung bình giờ đến/về. */
function thongKeNgay(g) {
    const theoNgay = new Map();
    for (const l of g.luot) {
        const bd = new Date(l.start).getTime();
        const kt = Math.max(bd, new Date(l.end || l.start).getTime());
        const d = ngayVN(bd);
        const x = theoNgay.get(d) || { first: bd, last: kt, count: 0 };
        x.first = Math.min(x.first, bd);
        x.last = Math.max(x.last, kt);
        x.count += 1;
        theoNgay.set(d, x);
    }
    const cac = [...theoNgay.values()];
    g.ngayCoMat = theoNgay;
    g.soNgay = theoNgay.size;
    g.denTB = cac.reduce((s, x) => s + phutTrongNgay(x.first), 0) / cac.length;
    g.veTB = cac.reduce((s, x) => s + phutTrongNgay(x.last), 0) / cac.length;
    return g;
}

const demLoai = (ds) => ({
    staff: ds.filter((g) => g.kind === 'staff').length,
    returning: ds.filter((g) => g.kind === 'returning').length,
    stranger: ds.filter((g) => g.kind === 'stranger').length,
});

/** Lấy tối đa n phần tử rải đều — ảnh mặt của cả tuần, không chỉ của Thứ Hai. */
const raiDeu = (arr, n) => (arr.length <= n ? arr : Array.from({ length: n }, (_, i) => arr[Math.floor((i * arr.length) / n)]));

/**
 * Số liệu một tuần. `ngay`: một ngày bất kỳ trong tuần. `den` (ms): tính tới đâu
 * (mặc định bây giờ; tuần đã qua thì tới hết Chủ nhật).
 * `thongKe` tách riêng phần không cần CSDL để kiểm thử được.
 */
function thongKe({ thu2, tuMs, denMs, hetMs, rows, ds, truoc, camCua = () => null, khoaNguoi = (r) => String(r.person_id ?? r.display_name) }) {
    const ngayTrongTuan = Array.from({ length: 7 }, (_, i) => congNgay(thu2, i));
    for (const g of ds) thongKeNgay(g);

    const luotTheoNgay = new Map();
    const theoGio = new Array(24).fill(0);
    const theoCamera = new Map();
    for (const r of rows) {
        const t = new Date(r.appearances?.start_time).getTime();
        if (!Number.isFinite(t)) continue;
        const d = ngayVN(t);
        luotTheoNgay.set(d, (luotTheoNgay.get(d) || 0) + 1);
        theoGio[Math.floor(phutTrongNgay(t) / 60)] += 1;
        const cam = camCua(r) || 'Không rõ camera';
        const c = theoCamera.get(cam) || { luot: 0, nguoi: new Set() };
        c.luot += 1;
        c.nguoi.add(khoaNguoi(r));
        theoCamera.set(cam, c);
    }

    const theoNgay = ngayTrongTuan.map((d) => {
        const co = ds.filter((g) => g.ngayCoMat.has(d));
        return {
            ngay: d,
            thu: thuCua(d),
            chuaToi: R.moc(d, '00:00') >= denMs,
            ...demLoai(co),
            nguoi: co.length,
            luot: luotTheoNgay.get(d) || 0,
        };
    });

    const xep = (a, b) => b.soNgay - a.soNgay || b.total - a.total || a.name.localeCompare(b.name);
    const nhanSu = ds.filter((g) => g.kind === 'staff').sort(xep);
    const nguoiCu = ds.filter((g) => g.kind === 'returning').sort(xep);
    // Người lạ quay lại nhiều ngày lên đầu, rồi tới người xuất hiện nhiều lượt.
    const nguoiLa = ds.filter((g) => g.kind === 'stranger').sort((a, b) => b.soNgay - a.soNgay || b.count - a.count);

    const gioDong = theoGio.reduce((best, n, h) => (n > theoGio[best] ? h : best), 0);
    const ngayDong = theoNgay.reduce((best, x) => (x.nguoi > best.nguoi ? x : best), theoNgay[0]);
    return {
        thu2,
        chuNhat: ngayTrongTuan[6],
        tuMs,
        denMs,
        tronTuan: denMs >= hetMs,
        tongLuot: rows.length,
        dem: demLoai(ds),
        truoc,
        theoNgay,
        nhanSu,
        nguoiCu,
        nguoiLa,
        quayLai: nguoiLa.filter((g) => g.soNgay >= 2).length,
        gioNhanSu: nhanSu.reduce((s, g) => s + g.total, 0),
        gioDong: theoGio[gioDong] ? { gio: gioDong, luot: theoGio[gioDong] } : null,
        ngayDong: ngayDong?.nguoi ? ngayDong : null,
        theoCamera: [...theoCamera.entries()].map(([ten, c]) => ({ ten, luot: c.luot, nguoi: c.nguoi.size })).sort((a, b) => b.luot - a.luot),
    };
}

async function lapBaoCaoTuan(ngay, { den } = {}) {
    const thu2 = dauTuan(ngay);
    const tuMs = R.moc(thu2, '00:00');
    const hetMs = R.moc(congNgay(thu2, 7), '00:00');
    const denMs = Math.min(den ?? Date.now(), hetMs);
    const { MongoClient } = require(path.join(R.BE, 'node_modules/mongodb'));
    const client = new MongoClient(process.env.MONGO_DB_URL || 'mongodb://127.0.0.1:27017/TrienLamDB');
    await client.connect();
    try {
        const db = client.db();
        const danhMuc = await R.napDanhMuc(db);
        const rows = await R.luotTrong(db, tuMs, denMs);
        const camTheoVideo = await R.cameraTheoVideo(db, danhMuc, rows);
        const camCua = (r) => camTheoVideo.get(String(r.video_id)) || null;
        const ds = R.gomNguoi(rows, danhMuc.nguoiTheoId, danhMuc.giuCho, camCua);
        for (const g of ds) {
            if (g.person) {
                g.code = g.person.person_code;
                g.position = danhMuc.chucVu.get(String(g.person.position_id)) || '';
            }
        }
        // Cùng kỳ tuần trước: Thứ Hai 00:00 tới đúng thứ, đúng giờ của tuần trước.
        const rowsTruoc = await R.luotTrong(db, tuMs - 7 * NGAY_MS, denMs - 7 * NGAY_MS);
        const truoc = { ...demLoai(R.gomNguoi(rowsTruoc, danhMuc.nguoiTheoId, danhMuc.giuCho)), luot: rowsTruoc.length };

        // Người lạ cùng trỏ về hồ sơ giữ chỗ Unknown — phân biệt bằng nhãn, như gomNguoi.
        const khoaNguoi = (r) => {
            const pid = r.person_id ? String(r.person_id) : '';
            return !pid || danhMuc.giuCho.has(pid) ? `s:${r.display_name}` : `p:${pid}`;
        };
        const bc = thongKe({ thu2, tuMs, denMs, hetMs, rows, ds, truoc, camCua, khoaNguoi });
        // Ảnh: mọi nhân sự và người cũ, cùng những người lạ sẽ hiện trong mail.
        const canAnh = [...bc.nhanSu, ...bc.nguoiCu, ...bc.nguoiLa.slice(0, MAX_NGUOI_LA)];
        for (const g of canAnh) g.urls = raiDeu([...new Set(g.urls)], MAX_ANH_MOI_NGUOI);
        await R.chonAnh(canAnh, db);
        return bc;
    } finally {
        await client.close();
    }
}

// ----------------------------------------------------------------- hiển thị

const { C, FONT, esc } = R;

const nhanTuan = (bc) => `${dm(bc.thu2)} – ${dmy(bc.chuNhat)}`;
/** "số liệu đến 17:00 Chủ nhật 26/10" khi tuần chưa hết. */
const denLuc = (bc) => (bc.tronTuan ? 'trọn tuần' : `số liệu đến ${R.gio(bc.denMs)} ${THU_DAI[thuCua(ngayVN(bc.denMs))]} ${dm(ngayVN(bc.denMs))}`);

/** Bảy ô T2…CN: ô tô màu là ngày có mặt. */
function oNgay(g, bc) {
    const o = bc.theoNgay
        .map((x) => {
            const co = g.ngayCoMat.has(x.ngay);
            const nen = co ? C.tim : x.chuaToi ? '#ffffff' : C.nen;
            const chu = co ? '#ffffff' : '#9ca3af';
            const vien = x.chuaToi ? `1px dashed ${C.vien}` : `1px solid ${co ? C.tim : C.vien}`;
            return `<td width="30" align="center" style="width:30px;height:20px;background:${nen};color:${chu};border:${vien};border-radius:5px;font-size:10px;font-weight:600">${THU_NGAN[x.thu]}</td>`;
        })
        .join('<td width="3" style="width:3px"></td>');
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:7px"><tr>${o}</tr></table>`;
}

function dongChamCong(g, bc, srcAnh) {
    const phu = [g.code, g.position].filter(Boolean).map(esc).join(' · ');
    const soNgayCo = bc.theoNgay.filter((x) => !x.chuaToi).length;
    const chiTiet = [
        `<b style="color:${C.chu}">${g.soNgay}/${soNgayCo} ngày</b>`,
        `đến TB <b style="color:${C.chu}">${hhmm(g.denTB)}</b>`,
        `về TB <b style="color:${C.chu}">${hhmm(g.veTB)}</b>`,
        `tổng ${R.thoiLuong(g.total)}`,
        `${g.count} lượt`,
    ].join(' · ');
    return `<tr><td style="padding:12px 28px;border-top:1px solid ${C.vien}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="56" valign="top" style="width:56px">${R.o(g, srcAnh, 48)}</td>
<td valign="top" style="padding-left:12px">
<div style="font-size:14px;font-weight:600;color:${C.chu}">${esc(g.name)}${phu ? `<span style="font-size:12px;font-weight:400;color:${C.phu}"> · ${phu}</span>` : ''}</div>
${oNgay(g, bc)}
<div style="font-size:12px;color:${C.phu};margin-top:6px;line-height:1.5">${chiTiet}</div>
</td></tr></table></td></tr>`;
}

function luoiNguoiLaTuan(ds, srcAnh) {
    const hien = ds.slice(0, MAX_NGUOI_LA);
    const cot = 4;
    const hang = [];
    for (let i = 0; i < hien.length; i += cot) hang.push(hien.slice(i, i + cot));
    const dong = hang
        .map(
            (h) =>
                `<tr>${h
                    .map((g) => {
                        const ngay = [...g.ngayCoMat.keys()].sort().map((d) => THU_NGAN[thuCua(d)]).join(', ');
                        const nhieu = g.soNgay >= 2;
                        return `<td width="25%" valign="top" align="center" style="padding:10px 4px">${R.o(g, srcAnh, 56)}
<div style="font-size:12px;font-weight:600;color:${C.chu};margin-top:6px">${esc(g.name)}</div>
<div style="font-size:11px;color:${nhieu ? C.cam : C.phu};font-weight:${nhieu ? 600 : 400}">${g.soNgay} ngày · ${g.count} lượt</div>
<div style="font-size:11px;color:${C.phu}">${ngay}</div></td>`;
                    })
                    .join('')}${'<td width="25%"></td>'.repeat(cot - h.length)}</tr>`
        )
        .join('');
    const con = ds.length - hien.length;
    return `<tr><td style="padding:6px 22px 14px;border-top:1px solid ${C.vien}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dong}</table>
${con > 0 ? `<div style="font-size:12px;color:${C.phu};padding:0 6px">… và ${con} người lạ khác — xem trang Lượt xuất hiện.</div>` : ''}</td></tr>`;
}

function bangTheoNgay(bc) {
    const max = Math.max(1, ...bc.theoNgay.map((x) => x.nguoi));
    const dong = bc.theoNgay
        .map((x) => {
            const nhan = `<td width="78" style="width:78px;padding:7px 0;font-size:13px;color:${C.chu};white-space:nowrap"><b>${THU_NGAN[x.thu]}</b> <span style="color:${C.phu}">${dm(x.ngay)}</span></td>`;
            if (x.chuaToi) return `<tr>${nhan}<td colspan="2" style="padding:7px 0;font-size:12px;color:#9ca3af">chưa tới</td></tr>`;
            if (!x.nguoi) return `<tr>${nhan}<td colspan="2" style="padding:7px 0;font-size:12px;color:${C.phu}">không ghi nhận ai</td></tr>`;
            const rong = Math.max(4, Math.round((x.nguoi / max) * 100));
            const quen = x.staff + x.returning;
            const phanQuen = Math.round((quen / x.nguoi) * 100);
            const thanh = [
                quen ? `<td width="${phanQuen}%" style="background:${C.tim};height:12px;font-size:0;line-height:0">&nbsp;</td>` : '',
                x.stranger ? `<td width="${100 - phanQuen}%" style="background:#f59e0b;height:12px;font-size:0;line-height:0">&nbsp;</td>` : '',
            ].join('');
            const ghiChu = [x.staff && `${x.staff} nhân sự`, x.returning && `${x.returning} người cũ`, x.stranger && `${x.stranger} người lạ`].filter(Boolean).join(' · ');
            return `<tr>${nhan}
<td style="padding:7px 10px 7px 0"><table role="presentation" width="${rong}%" cellpadding="0" cellspacing="0" style="border-radius:4px;overflow:hidden"><tr>${thanh}</tr></table>
<div style="font-size:11px;color:${C.phu};margin-top:3px">${ghiChu}</div></td>
<td width="92" align="right" style="width:92px;padding:7px 0;font-size:13px;color:${C.chu};white-space:nowrap"><b>${x.nguoi}</b> người<br><span style="font-size:11px;color:${C.phu}">${x.luot} lượt</span></td></tr>`;
        })
        .join('');
    return `<tr><td style="padding:4px 28px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dong}</table>
<div style="font-size:11px;color:${C.phu};margin-top:4px"><span style="color:${C.tim}">■</span> nhân sự &amp; người cũ &nbsp; <span style="color:#f59e0b">■</span> người lạ</div></td></tr>`;
}

function bangCamera(bc) {
    if (!bc.theoCamera.length) return '';
    const dong = bc.theoCamera
        .map(
            (c) =>
                `<tr><td style="padding:6px 0;border-top:1px solid ${C.vien};font-size:13px;color:${C.chu}">${esc(c.ten)}</td><td align="right" style="padding:6px 0;border-top:1px solid ${C.vien};font-size:13px;color:${C.chu};white-space:nowrap">${c.luot} lượt · ${c.nguoi} người</td></tr>`
        )
        .join('');
    return R.tieuDeMuc('Theo camera', bc.theoCamera.length) + `<tr><td style="padding:0 28px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dong}</table></td></tr>`;
}

function veMailTuan(bc, srcAnh) {
    // Mũi tên trung tính, không tô xanh/đỏ: nhân sự tăng là tốt, người lạ tăng thì không.
    const o4 = (so, nhan, mau, truoc) =>
        `<td width="25%" align="center" style="padding:12px 4px;background:${C.nen};border-radius:10px"><div style="font-size:24px;font-weight:700;color:${mau}">${so}</div><div style="font-size:12px;color:${C.phu};margin-top:2px">${nhan}</div><div style="font-size:11px;color:${C.phu};margin-top:3px">${so > truoc ? '▲' : so < truoc ? '▼' : '='} tuần trước ${truoc}</div></td>`;
    const noiBat = [
        bc.gioNhanSu ? `Nhân sự có mặt tổng cộng <b style="color:${C.chu}">${R.thoiLuong(bc.gioNhanSu)}</b>` : '',
        bc.ngayDong ? `Ngày đông nhất: <b style="color:${C.chu}">${THU_DAI[bc.ngayDong.thu]} ${dm(bc.ngayDong.ngay)}</b> (${bc.ngayDong.nguoi} người)` : '',
        bc.gioDong ? `Giờ đông nhất: <b style="color:${C.chu}">${hhmm(bc.gioDong.gio * 60)}–${hhmm(bc.gioDong.gio * 60 + 60)}</b> (${bc.gioDong.luot} lượt)` : '',
    ].filter(Boolean);

    let than = `<tr><td style="padding:16px 22px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="6"><tr>
${o4(bc.dem.staff, 'Nhân sự', C.tim, bc.truoc.staff)}${o4(bc.dem.returning, 'Người cũ', C.tim, bc.truoc.returning)}${o4(bc.dem.stranger, 'Người lạ', C.cam, bc.truoc.stranger)}${o4(bc.tongLuot, 'Lượt', C.chu, bc.truoc.luot)}
</tr></table>
${noiBat.length ? `<div style="font-size:13px;color:${C.phu};padding:8px 6px 0;line-height:1.7">${noiBat.join('<br>')}</div>` : ''}
</td></tr>`;

    if (!bc.tongLuot) {
        than += `<tr><td style="padding:20px 28px 24px;font-size:15px;color:${C.chu}">Cả tuần không ghi nhận ai xuất hiện.<br><span style="color:${C.phu};font-size:13px">Nếu trong tuần có người làm việc, hãy kiểm tra camera và máy AI còn chạy không.</span></td></tr>`;
    } else {
        than += R.tieuDeMuc('Theo ngày', bc.theoNgay.filter((x) => x.nguoi).length + ' ngày có người') + bangTheoNgay(bc);
        if (bc.nhanSu.length) than += R.tieuDeMuc('Nhân sự · chấm công tuần', bc.nhanSu.length, 'xếp theo số ngày có mặt') + bc.nhanSu.map((g) => dongChamCong(g, bc, srcAnh)).join('');
        if (bc.nguoiCu.length) than += R.tieuDeMuc('Người cũ', bc.nguoiCu.length, 'người lạ đã được duyệt vào nhận diện') + bc.nguoiCu.map((g) => dongChamCong(g, bc, srcAnh)).join('');
        if (bc.nguoiLa.length) {
            than += R.tieuDeMuc('Người lạ', bc.nguoiLa.length, bc.quayLai ? `${bc.quayLai} người quay lại từ 2 ngày trở lên` : 'chưa có trong hệ thống') + luoiNguoiLaTuan(bc.nguoiLa, srcAnh);
        }
        than += bangCamera(bc);
    }

    return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Báo cáo tuần ${esc(nhanTuan(bc))}</title></head>
<body style="margin:0;padding:0;background:${C.nen}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.nen}"><tr><td align="center" style="padding:20px 8px">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;font-family:${FONT};color:${C.chu}">
<tr><td style="padding:26px 28px;background:${C.timDam};color:#ffffff">
<div style="font-size:13px;opacity:.85">SmartCamera · Báo cáo thống kê tuần</div>
<div style="font-size:23px;font-weight:700;margin-top:4px">Tuần ${esc(nhanTuan(bc))}</div>
<div style="font-size:13px;opacity:.85;margin-top:4px">Thứ Hai ${dm(bc.thu2)} – Chủ nhật ${dm(bc.chuNhat)} · ${esc(denLuc(bc))}</div>
</td></tr>
${than}
<tr><td style="padding:20px 28px;background:${C.nen};font-size:12px;color:${C.phu};line-height:1.6">"Tuần trước" là cùng khoảng thời gian của tuần trước (Thứ Hai 00:00 đến cùng thứ, cùng giờ), để so sánh công bằng khi tuần này chưa hết. Giờ đến / về TB là trung bình lần thấy đầu tiên / cuối cùng của mỗi ngày có mặt. Ảnh là tấm rõ nét và chính diện nhất trong tuần.<br>Chi tiết từng lượt và video: trang Lượt xuất hiện.</td></tr>
</table></td></tr></table></body></html>`;
}

function veVanBanTuan(bc) {
    const d = [`Báo cáo thống kê tuần ${nhanTuan(bc)} (${denLuc(bc)})`, ''];
    d.push(`Nhân sự ${bc.dem.staff} (tuần trước ${bc.truoc.staff}) · Người cũ ${bc.dem.returning} (${bc.truoc.returning}) · Người lạ ${bc.dem.stranger} (${bc.truoc.stranger}) · ${bc.tongLuot} lượt (${bc.truoc.luot})`, '');
    d.push('THEO NGÀY');
    for (const x of bc.theoNgay) d.push(`- ${THU_NGAN[x.thu]} ${dm(x.ngay)}: ${x.chuaToi ? 'chưa tới' : `${x.nguoi} người, ${x.luot} lượt`}`);
    for (const [ten, ds] of [['NHÂN SỰ', bc.nhanSu], ['NGƯỜI CŨ', bc.nguoiCu]]) {
        if (!ds.length) continue;
        d.push('', `${ten} (${ds.length})`);
        for (const g of ds) d.push(`- ${g.name}: ${g.soNgay} ngày, đến TB ${hhmm(g.denTB)}, về TB ${hhmm(g.veTB)}, tổng ${R.thoiLuong(g.total)}`);
    }
    if (bc.nguoiLa.length) {
        d.push('', `NGƯỜI LẠ (${bc.nguoiLa.length}, ${bc.quayLai} người quay lại ≥ 2 ngày)`);
        for (const g of bc.nguoiLa.slice(0, MAX_NGUOI_LA)) d.push(`- ${g.name}: ${g.soNgay} ngày, ${g.count} lượt`);
    }
    return d.join('\n');
}

function tieuDeTuan(bc) {
    const n = bc.dem;
    const ai = [n.staff && `${n.staff} nhân sự`, n.returning && `${n.returning} người cũ`, n.stranger && `${n.stranger} người lạ`].filter(Boolean).join(', ');
    return `SmartCamera · Tuần ${nhanTuan(bc)}: ${ai ? `${ai} · ${bc.tongLuot} lượt` : 'không ghi nhận ai xuất hiện'}`;
}

/** Mọi nhóm có ảnh cần nhúng vào mail. */
const nhomCoAnh = (bc) => [...bc.nhanSu, ...bc.nguoiCu, ...bc.nguoiLa.slice(0, MAX_NGUOI_LA)].filter((g) => g.photo);

module.exports = { cauHinhTuan, tuanDenHan, dauTuan, congNgay, thuCua, thongKeNgay, thongKe, lapBaoCaoTuan, veMailTuan, veVanBanTuan, tieuDeTuan, nhomCoAnh, THU_DAI };
