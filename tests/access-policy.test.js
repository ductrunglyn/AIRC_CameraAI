/**
 * Khoá API theo vai trò (11/12/2026).
 *
 * LỖI THẬT: tới 11/12/2026 gần như mọi route bị comment phần xác thực trong khi
 * API mở ra Internet qua tunnel — ai có link cũng sửa, xoá được; và
 * /cameras/health trả cả chuỗi kết nối camera (có mật khẩu) cho khách.
 *
 * Bài này chỉ gọi KHÔNG kèm đăng nhập. Lệnh ghi dùng id không tồn tại, nên kể cả
 * khi khoá bị hỏng thì cũng không có dữ liệu thật nào bị đụng tới.
 *
 * Cần: backend đang chạy ở 127.0.0.1:8081
 */
const { test, describe } = require('node:test');
const assert = require('node:assert');

const API = process.env.API_BASE || 'http://127.0.0.1:8081/api';
const KHONG_CO = '000000000000000000000000';
const goi = (duong, method = 'GET', headers = {}) =>
    fetch(`${API}${duong}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: method === 'GET' ? undefined : '{}' });

describe('Khoá API theo vai trò', () => {
    for (const duong of ['/people?limit=1', '/videos?limit=1', '/person-appearances?limit=1', '/users', '/roles', '/images', '/reports/persons', '/face/strangers', '/cameras']) {
        test(`chưa đăng nhập không đọc được ${duong}`, async () => assert.equal((await goi(duong)).status, 401));
    }
    for (const [m, duong] of [['DELETE', `/videos/${KHONG_CO}`], ['PUT', `/people/${KHONG_CO}`], ['DELETE', `/cameras/${KHONG_CO}`], ['PUT', `/users/${KHONG_CO}`]]) {
        test(`chưa đăng nhập không ghi được ${m} ${duong}`, async () => assert.equal((await goi(duong, m)).status, 401));
    }
    test('khoá nội bộ sai bị từ chối', async () => {
        assert.equal((await goi('/people?limit=1', 'GET', { 'X-Service-Key': 'sai' })).status, 401);
    });
    test('trang khách vẫn xem được tình trạng camera, không lộ chuỗi kết nối', async () => {
        const r = await goi('/cameras/health');
        assert.equal(r.status, 200);
        const chu = await r.text();
        assert.ok(!chu.includes('connection_string') && !/rtsp:\/\//i.test(chu), 'lộ chuỗi kết nối camera');
    });
});
