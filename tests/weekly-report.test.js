/**
 * Mail thống kê tuần (scripts/weekly-report.js): tính tuần, lịch gửi Chủ nhật,
 * chấm công tuần và nội dung mail. Không cần MongoDB, máy AI hay SMTP.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert');
const W = require('../scripts/weekly-report.js');

const t = (ngay, hm) => Date.parse(`${ngay}T${hm}:00+07:00`);

describe('Báo cáo tuần', () => {
    test('tuần là Thứ Hai → Chủ nhật, kể cả khi qua tháng', () => {
        assert.strictEqual(W.dauTuan('2026-10-25'), '2026-10-19', 'Chủ nhật thuộc tuần bắt đầu Thứ Hai trước đó');
        assert.strictEqual(W.dauTuan('2026-10-19'), '2026-10-19');
        assert.strictEqual(W.dauTuan('2026-10-22'), '2026-10-19');
        assert.strictEqual(W.dauTuan('2026-11-01'), '2026-10-26');
        assert.strictEqual(W.congNgay('2026-10-26', 6), '2026-11-01');
        assert.strictEqual(W.thuCua('2026-10-25'), 0);
    });

    test('đến hạn: Chủ nhật từ 17:00, gửi bù tối đa 2 ngày sau, không gửi sớm', () => {
        const lich = { thu: 0, gio: '17:00' };
        const tuan19 = { ngay: '2026-10-25', thu2: '2026-10-19' };
        assert.strictEqual(W.tuanDenHan(t('2026-10-25', '16:59'), lich), null, 'Chủ nhật trước giờ hẹn');
        assert.deepStrictEqual(W.tuanDenHan(t('2026-10-25', '17:01'), lich), tuan19);
        assert.deepStrictEqual(W.tuanDenHan(t('2026-10-26', '09:00'), lich), tuan19, 'máy tắt hôm Chủ nhật -> Thứ Hai gửi bù');
        assert.deepStrictEqual(W.tuanDenHan(t('2026-10-27', '23:30'), lich), tuan19);
        assert.strictEqual(W.tuanDenHan(t('2026-10-28', '10:00'), lich), null, 'quá 2 ngày thì thôi');
        // Ngày gửi là Thứ Hai: Thứ Hai trước giờ hẹn KHÔNG gửi bù tuần trước nữa.
        assert.strictEqual(W.tuanDenHan(t('2026-10-26', '07:00'), { thu: 1, gio: '08:00' }), null);
    });

    test('cấu hình đọc từ monitor.env, giá trị sai thì về mặc định Chủ nhật 17:00', () => {
        assert.deepStrictEqual(W.cauHinhTuan({}), { thu: 0, gio: '17:00' });
        assert.deepStrictEqual(W.cauHinhTuan({ WEEKLY_REPORT_DAY: '6', WEEKLY_REPORT_TIME: '9:30' }), { thu: 6, gio: '9:30' });
        assert.deepStrictEqual(W.cauHinhTuan({ WEEKLY_REPORT_DAY: '7', WEEKLY_REPORT_TIME: 'chiều' }), { thu: 0, gio: '17:00' });
    });

    test('chấm công: số ngày có mặt, giờ đến / về trung bình theo từng ngày', () => {
        const g = W.thongKeNgay({
            luot: [
                { start: new Date(t('2026-10-20', '08:00')), end: new Date(t('2026-10-20', '08:30')) },
                { start: new Date(t('2026-10-20', '16:00')), end: new Date(t('2026-10-20', '17:00')) },
                { start: new Date(t('2026-10-22', '09:00')), end: new Date(t('2026-10-22', '16:00')) },
            ],
        });
        assert.strictEqual(g.soNgay, 2);
        assert.strictEqual(g.denTB, 8.5 * 60, 'đến 08:00 và 09:00 -> TB 08:30');
        assert.strictEqual(g.veTB, 16.5 * 60, 'về 17:00 và 16:00 -> TB 16:30');
    });

    test('mail: ngày chưa tới, người lạ quay lại lên đầu, tiêu đề, thoát HTML', () => {
        const thu2 = '2026-10-19';
        const luot = (ngay, hm, phut = 10) => ({ start: new Date(t(ngay, hm)), end: new Date(t(ngay, hm) + phut * 60e3) });
        const nhom = (name, kind, ds) => ({ key: name, name, kind, luot: ds, count: ds.length, total: ds.length * 600e3, urls: [], cameras: new Set() });
        const ds = [
            nhom('A <b>', 'staff', [luot('2026-10-20', '08:00'), luot('2026-10-21', '08:20')]),
            nhom('Người cũ 1', 'returning', [luot('2026-10-21', '10:00')]),
            nhom('Người lạ 5', 'stranger', [luot('2026-10-20', '11:00')]),
            nhom('Người lạ 9', 'stranger', [luot('2026-10-20', '12:00'), luot('2026-10-21', '12:00')]),
        ];
        const rows = ds.flatMap((g) => g.luot.map((l) => ({ person_id: g.key, appearances: { start_time: l.start } })));
        // Gửi tay giữa tuần: Thứ Tư 21/10 lúc 18:00 -> Thứ Năm trở đi là "chưa tới".
        const bc = W.thongKe({ thu2, tuMs: t(thu2, '00:00'), denMs: t('2026-10-21', '18:00'), hetMs: t('2026-10-26', '00:00'), rows, ds, truoc: { staff: 2, returning: 0, stranger: 1, luot: 3 } });

        assert.deepStrictEqual(bc.dem, { staff: 1, returning: 1, stranger: 2 });
        assert.deepStrictEqual(bc.theoNgay.map((x) => (x.chuaToi ? 'x' : x.nguoi)), [0, 3, 3, 'x', 'x', 'x', 'x']);
        assert.deepStrictEqual(bc.nguoiLa.map((g) => g.name), ['Người lạ 9', 'Người lạ 5'], 'người lạ quay lại 2 ngày lên đầu');
        assert.strictEqual(bc.quayLai, 1);
        assert.strictEqual(bc.ngayDong.ngay, '2026-10-20');
        assert.strictEqual(W.tieuDeTuan(bc), 'SmartCamera · Tuần 19/10 – 25/10/2026: 1 nhân sự, 1 người cũ, 2 người lạ · 6 lượt');

        const html = W.veMailTuan(bc, () => 'cid:x');
        assert.ok(html.includes('A &lt;b&gt;') && !html.includes('A <b>'));
        assert.ok(html.includes('chưa tới'));
        assert.ok(html.includes('1 người quay lại từ 2 ngày trở lên'));
        assert.ok(html.includes('số liệu đến 18:00 Thứ Tư 21/10'));
        assert.ok(html.includes('2/3 ngày'), 'nhân sự A: 2 ngày có mặt trên 3 ngày đã qua');
        assert.ok(html.includes('▼ tuần trước 2'), 'so với cùng kỳ tuần trước');

        const trong = W.thongKe({ thu2, tuMs: t(thu2, '00:00'), denMs: t('2026-10-26', '00:00'), hetMs: t('2026-10-26', '00:00'), rows: [], ds: [], truoc: { staff: 0, returning: 0, stranger: 0, luot: 0 } });
        assert.ok(W.veMailTuan(trong, () => '').includes('Cả tuần không ghi nhận ai xuất hiện'));
        assert.ok(W.veMailTuan(trong, () => '').includes('trọn tuần'));
        assert.strictEqual(W.tieuDeTuan(trong), 'SmartCamera · Tuần 19/10 – 25/10/2026: không ghi nhận ai xuất hiện');
    });
});
