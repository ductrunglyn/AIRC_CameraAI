/**
 * Kiểm thử HỢP ĐỒNG giữa máy chủ AI và backend.
 *
 * Mọi bài ở đây đều tái hiện một lỗi ĐÃ THẬT SỰ XẢY RA trên hệ thống này, không
 * phải lỗi tưởng tượng. Đó là nguyên tắc chọn bài: không đặt chỉ tiêu phủ bao
 * nhiêu phần trăm, mà mỗi lần sửa lỗi thì để lại một bài chặn nó tái diễn.
 *
 * Chạy:  node --test tests/
 * Cần:   backend đang chạy ở 127.0.0.1:8081
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert');

const API = process.env.API_BASE || 'http://127.0.0.1:8081/api';
const CAMERA_ID = process.env.TEST_CAMERA_ID || '68c64d8d37a90808d37e0d0d';

const created = [];

// Từ 11/12/2026 API khoá theo vai trò; máy chủ AI tự giới thiệu bằng khoá nội bộ
// (modules/khoa_noi_bo.py) nên bài kiểm thử hợp đồng cũng gọi y như vậy.
const KHOA = process.env.INTERNAL_API_KEY || (() => {
    try {
        const env = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'backend', '.env'), 'utf8');
        return (env.match(/^INTERNAL_API_KEY=(.*)$/m) || [])[1]?.trim();
    } catch { return undefined; }
})();

async function api(path, init = {}) {
    const res = await fetch(`${API}${path}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(KHOA ? { 'X-Service-Key': KHOA } : {}), ...(init.headers || {}) },
    });
    let body = null;
    const text = await res.text();
    if (text) {
        try { body = JSON.parse(text); } catch { body = text; }
    }
    return { status: res.status, body };
}

before(async () => {
    const health = await api('/health');
    assert.equal(health.status, 200, 'backend phải đang chạy trước khi kiểm thử');
});

after(async () => {
    for (const id of created) {
        await api(`/videos/${id}`, { method: 'DELETE' }).catch(() => {});
    }
});

describe('Hợp đồng API video', () => {
    /**
     * LỖI THẬT (14/8): endpoint metadata trả HTTP 204, nhưng máy chủ AI chỉ chấp
     * nhận 200/201 nên coi mọi lần lưu thành công là thất bại, rồi XOÁ bản ghi
     * vừa tạo. Hậu quả: mọi đoạn video quay được đều biến mất không dấu vết.
     */
    test('PUT /videos/:id/metadata trả về mã 2xx khi thành công', async () => {
        const create = await api('/videos', {
            method: 'POST',
            body: JSON.stringify({
                start_time: new Date().toISOString(),
                end_time: new Date().toISOString(),
                camera: { camera_id: CAMERA_ID },
            }),
        });
        assert.ok(create.status >= 200 && create.status < 300, `tạo video: HTTP ${create.status}`);
        const id = create.body.data._id;
        created.push(id);

        const put = await api(`/videos/${id}/metadata`, {
            method: 'PUT',
            body: JSON.stringify({
                video_url: 'https://res.cloudinary.com/x/video/upload/v1/test.mp4',
                video_bytes: 123456,
                person_list: [],
                end_time: new Date().toISOString(),
            }),
        });

        assert.ok(
            put.status >= 200 && put.status < 300,
            `metadata phải trả 2xx, nhận được ${put.status}. ` +
            'Máy chủ AI dùng khoảng 2xx để quyết định giữ hay xoá bản ghi.'
        );
    });

    /**
     * LỖI THẬT (14/8): schema zod không khai báo `video_bytes` nên zod lặng lẽ
     * loại bỏ trường này. Suốt thời gian đó 0/336 bản ghi có kích thước, và script
     * dọn theo dung lượng phải hỏi Cloudinary từng video một.
     */
    test('video_bytes được lưu chứ không bị schema loại bỏ', async () => {
        const create = await api('/videos', {
            method: 'POST',
            body: JSON.stringify({
                start_time: new Date().toISOString(),
                end_time: new Date().toISOString(),
                camera: { camera_id: CAMERA_ID },
            }),
        });
        const id = create.body.data._id;
        created.push(id);

        const BYTES = 987654;
        await api(`/videos/${id}/metadata`, {
            method: 'PUT',
            body: JSON.stringify({
                video_url: 'https://res.cloudinary.com/x/video/upload/v1/test2.mp4',
                video_bytes: BYTES,
                person_list: [],
                end_time: new Date().toISOString(),
            }),
        });

        const got = await api(`/videos/${id}`);
        // GET một video trả về { data: { video: {...}, ... } } chứ không phải
        // { data: {...} } như các endpoint danh sách — hai hình dạng khác nhau
        // trong cùng một API là thứ đáng thống nhất lại sau này.
        const video = got.body?.data?.video ?? got.body?.data;
        assert.equal(
            video?.video_bytes, BYTES,
            'video_bytes phải được lưu. Thiếu trường này trong UpdateVideoMetadataSchema ' +
            'thì zod bỏ đi mà không báo lỗi.'
        );
    });

    /**
     * LỖI THẬT (13/8): danh sách hiện bản ghi cũ nhất ở trang 1, bản ghi mới nằm
     * tận trang 151. BaseRepository.findAll giờ luôn sắp xếp _id giảm dần.
     */
    test('danh sách video trả về bản ghi mới nhất trước', async () => {
        const res = await api('/videos?page=1&limit=5');
        assert.equal(res.status, 200);
        const rows = res.body.data;
        assert.ok(Array.isArray(rows) && rows.length >= 2, 'cần ít nhất 2 bản ghi để so sánh');

        for (let i = 1; i < rows.length; i++) {
            assert.ok(
                String(rows[i - 1]._id) > String(rows[i]._id),
                'phải sắp xếp mới nhất trước (_id giảm dần)'
            );
        }
    });
});

describe('Sức khoẻ dịch vụ', () => {
    /**
     * LỖI THẬT (15/8): cách duy nhất để kiểm tra backend là /cameras/health, mà
     * endpoint đó đi dò từng camera nên mất 5 giây khi bộ đệm nguội — vượt thời
     * gian chờ của công cụ giám sát và làm backend khoẻ bị báo là đã chết.
     */
    test('/health trả lời dưới 1 giây', async () => {
        const t0 = Date.now();
        const res = await api('/health');
        const ms = Date.now() - t0;

        assert.equal(res.status, 200);
        assert.ok(ms < 1000, `mất ${ms}ms — endpoint sức khoẻ không được phụ thuộc vào việc dò camera`);
        assert.equal(res.body.checks.mongo.ok, true);
    });

    test('/health báo đúng trạng thái từng phụ thuộc', async () => {
        const res = await api('/health');
        assert.ok(res.body.checks.mongo, 'phải báo trạng thái mongo');
        assert.ok(res.body.checks.redis, 'phải báo trạng thái redis');
        assert.equal(typeof res.body.uptime_seconds, 'number');
    });
});
