/**
 * Mail báo cáo hằng ngày (scripts/daily-report.js): gộp khoảng có mặt, phân loại
 * người, tên hiển thị và nội dung mail. Không cần MongoDB, máy AI hay SMTP.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert');
const r = require('../scripts/daily-report.js');

const t = (hm) => `2026-10-20T${hm}:00+07:00`;

describe('Báo cáo hằng ngày', () => {
    test('lượt cách nhau ≤ 10 phút gộp thành một khoảng, xa hơn thì tách', () => {
        const k = r.gopKhoang([
            { start: t('08:12'), end: t('08:20') },
            { start: t('13:05'), end: t('13:20') }, // không theo thứ tự thời gian
            { start: t('08:25'), end: t('08:40') }, // cách 5 phút -> gộp
            { start: t('08:55'), end: t('09:00') }, // cách 15 phút -> khoảng mới
        ]);
        assert.deepStrictEqual(
            k.map((x) => [new Date(x.start).toISOString(), new Date(x.end).toISOString(), x.count]),
            [
                [new Date(t('08:12')).toISOString(), new Date(t('08:40')).toISOString(), 2],
                [new Date(t('08:55')).toISOString(), new Date(t('09:00')).toISOString(), 1],
                [new Date(t('13:05')).toISOString(), new Date(t('13:20')).toISOString(), 1],
            ]
        );
    });

    test('lượt nằm gọn trong lượt trước không làm khoảng ngắn lại', () => {
        const k = r.gopKhoang([{ start: t('08:00'), end: t('09:00') }, { start: t('08:10'), end: t('08:20') }]);
        assert.strictEqual(k.length, 1);
        assert.strictEqual(new Date(k[0].end).getTime(), new Date(t('09:00')).getTime());
    });

    test('tên lưu không dấu hiện ra tiếng Việt', () => {
        assert.strictEqual(r.hienTen('Nguoi Cu 4'), 'Người cũ 4');
        assert.strictEqual(r.hienTen('Stranger 194'), 'Người lạ 194');
        assert.strictEqual(r.hienTen('Nguyen Van Trung'), 'Nguyen Van Trung');
        assert.strictEqual(r.thoiLuong(30 * 1000), 'dưới 1 phút');
        assert.strictEqual(r.thoiLuong(125 * 60 * 1000), '2 giờ 5 phút');
    });

    test('gom theo người: nhân sự theo id, người lạ theo nhãn, người cũ tách riêng', () => {
        const nguoi = new Map([
            ['p1', { _id: 'p1', full_name: 'Nguyen Van Trung' }],
            ['p2', { _id: 'p2', full_name: 'Nguoi Cu 1' }],
            ['u', { _id: 'u', full_name: 'Unknown', person_code: 'UNKNOWN' }],
        ]);
        const luot = (pid, ten, hm, urls = []) => ({ person_id: pid, display_name: ten, face_image_urls: urls, appearances: { start_time: t(hm), end_time: t(hm) } });
        const ds = r.gomNguoi(
            [
                luot('p1', 'Nguyen Van Trung', '09:00', ['a']),
                luot('u', 'Stranger 7', '08:00'),
                luot('p1', 'Nguyen Van Trung', '15:00', ['b']),
                luot('p2', 'Nguoi Cu 1', '10:00'),
                luot('u', 'Stranger 8', '11:00'),
            ],
            nguoi,
            new Set(['u'])
        );
        assert.deepStrictEqual(ds.map((g) => [g.name, g.kind, g.count]), [
            ['Người lạ 7', 'stranger', 1],
            ['Nguyen Van Trung', 'staff', 2],
            ['Người cũ 1', 'returning', 1],
            ['Người lạ 8', 'stranger', 1],
        ]);
        assert.deepStrictEqual(ds[1].urls, ['a', 'b'], 'ảnh của MỌI lượt trong ngày đều vào vòng chọn ảnh đẹp nhất');
    });

    const g = (name, kind, khoang = [['09:00', '09:30']]) => {
        const k = khoang.map(([a, b]) => ({ start: Date.parse(t(a)), end: Date.parse(t(b)) }));
        return { name, kind, khoang: k, first: k[0].start, last: k[k.length - 1].end, total: 30 * 60e3, count: k.length, cameras: new Set(['CAM001']) };
    };
    const phan = (kieu, tuNhan, denNhan, ds, ten = 'Cả ngày') => ({ kieu, ten, tuNhan, denNhan, tongLuot: ds.length, ds });

    test('mail một phần: tiêu đề đếm đúng, tên được thoát HTML, khoảng trống vẫn có nội dung', () => {
        const bc = { ngay: '2026-10-20', phien: 'ngay', phan: [phan('chi_tiet', '00:00', '24:00', [g('A <b>', 'staff'), g('Người lạ 3', 'stranger')])] };
        assert.strictEqual(r.tieuDe(bc), 'SmartCamera · 20/10/2026: 1 nhân sự, 1 người lạ');
        const html = r.veMail(bc, () => 'cid:x');
        assert.ok(html.includes('A &lt;b&gt;') && !html.includes('A <b>'));
        assert.ok(html.includes('09:00 – 09:30'));
        assert.ok(!html.includes('chưa thấy'), 'bỏ dòng "Nhân sự chưa thấy hôm nay" theo yêu cầu 21/10');
        const trong = { ...bc, phan: [phan('chi_tiet', '00:00', '24:00', [])] };
        assert.ok(r.veMail(trong, () => '').includes('Không ghi nhận ai xuất hiện trong khoảng 00:00 – 24:00'));
        assert.strictEqual(r.tieuDe(trong), 'SmartCamera · 20/10/2026: không ghi nhận ai xuất hiện');
    });

    test('hai buổi: sáng 00:00–12:00; chiều 12:00–16:30 kèm tổng hợp cả ngày', () => {
        assert.deepStrictEqual([r.PHIEN.sang.tu, r.PHIEN.sang.den, r.PHIEN.chieu.tu, r.PHIEN.chieu.den], ['00:00', '12:00', '12:00', '16:30']);
        assert.ok(r.PHIEN.chieu.tongHop && !r.PHIEN.sang.tongHop);
        assert.strictEqual(r.moc('2026-10-20', '12:00'), Date.parse(t('12:00')));
        assert.strictEqual(r.moc('2026-10-20', '24:00'), Date.parse('2026-10-21T00:00:00+07:00'));

        const trung = g('Nguyen Van Trung', 'staff', [['08:12', '08:40'], ['13:05', '13:20']]);
        const bc = {
            ngay: '2026-10-20',
            phien: 'chieu',
            phan: [
                phan('chi_tiet', '12:00', '16:30', [g('Nguyen Van Trung', 'staff', [['13:05', '13:20']])], 'Buổi chiều'),
                phan('tong_hop', '00:00', '16:30', [trung, g('Nguoi cu', 'returning', [['10:00', '10:05']]), g('Người lạ 9', 'stranger')], 'Tổng hợp cả ngày'),
            ],
        };
        assert.strictEqual(r.tieuDe(bc), 'SmartCamera · Chiều 20/10/2026: 1 nhân sự · cả ngày 3 người');
        const html = r.veMail(bc, () => 'cid:x');
        assert.ok(html.includes('1. Buổi chiều') && html.includes('2. Tổng hợp cả ngày'));
        assert.ok(html.includes('Buổi chiều 12:00 – 16:30 · kèm tổng hợp cả ngày'));
        assert.match(html, /Sáng<\/b> 08:12 – 08:40<br><b[^>]*>Chiều<\/b> 13:05 – 13:20/, 'tổng hợp tách khoảng có mặt theo buổi');
        const sang = { ngay: '2026-10-20', phien: 'sang', phan: [bc.phan[1]] };
        assert.ok(r.tieuDe(sang).startsWith('SmartCamera · Sáng 20/10/2026:'));
    });
});
