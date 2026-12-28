#!/usr/bin/env node
/**
 * Dọn dữ liệu rác tích lại từ trước khi hệ thống có ngưỡng lưu tối thiểu.
 *
 * Hai loại rác, sinh ra từ hai lỗi khác nhau đã sửa:
 *
 *   1. BẢN GHI LỊCH SỬ XUẤT HIỆN QUÁ NGẮN.
 *      Khoảng cách gộp lượt từng là 2 giây, nên một người đứng trước camera
 *      90 giây bị cắt thành nhiều dòng rời rạc 1-3 giây. Nay khoảng cách là 30
 *      giây (APPEARANCE_GAP_SECONDS) nên rác kiểu này không sinh thêm, nhưng
 *      những dòng cũ vẫn nằm đó và làm hỏng cả danh sách lẫn thống kê.
 *
 *   2. VIDEO KHÔNG CÓ NGƯỜI NÀO.
 *      person_ids rỗng: đoạn quay được vì có CHUYỂN ĐỘNG (rèm lay, đèn đổi)
 *      chứ không có ai. Không bản ghi lịch sử nào trỏ tới chúng — đã kiểm tra
 *      trước khi xoá, chứ không tin vào giả định.
 *
 * Xoá video gồm CẢ tài nguyên trên Cloudinary, không chỉ dòng trong CSDL. Xoá
 * mỗi dòng CSDL thì file vẫn nằm trên Cloudinary vĩnh viễn mà không còn gì trỏ
 * tới — vừa tốn dung lượng gói miễn phí vừa không có cách nào tìm lại để xoá.
 *
 * Dùng:
 *   node scripts/don-du-lieu-rac.js                    # xem trước, KHÔNG xoá
 *   node scripts/don-du-lieu-rac.js --apply            # xoá thật
 *   node scripts/don-du-lieu-rac.js --apply --giay=4   # đổi ngưỡng (mặc định 4)
 *   node scripts/don-du-lieu-rac.js --apply --chi-video       # chỉ dọn video
 *   node scripts/don-du-lieu-rac.js --apply --chi-lich-su     # chỉ dọn lịch sử
 */

const path = require('path');
const BE = path.join(__dirname, '..', 'backend');
require(path.join(BE, 'node_modules/dotenv')).config({ path: path.join(BE, '.env') });
const { MongoClient } = require(path.join(BE, 'node_modules/mongodb'));
const cloudinary = require(path.join(BE, 'node_modules/cloudinary')).v2;
cloudinary.config({ secure: true });

const APPLY = process.argv.includes('--apply');
const CHI_VIDEO = process.argv.includes('--chi-video');
const CHI_LICH_SU = process.argv.includes('--chi-lich-su');
const GIAY = Number((process.argv.find((a) => a.startsWith('--giay=')) || '').split('=')[1] || 4);
const BATCH = 100; // Cloudinary nhận tối đa 100 public_id mỗi lần

/** Rút public_id từ URL Cloudinary. Cùng cách với scripts/cleanup-cloudinary.js. */
function publicIdFromUrl(url) {
    try {
        const p = new URL(url).pathname;
        const i = p.indexOf('/upload/');
        if (i === -1) return null;
        const parts = p.slice(i + 8).split('/').filter(Boolean);
        while (parts.length && (/^[a-z]{1,3}_/.test(parts[0]) || /^v\d+$/.test(parts[0]))) parts.shift();
        if (!parts.length) return null;
        return parts.join('/').replace(/\.[^/.]+$/, '');
    } catch {
        return null;
    }
}

const RONG = { $or: [{ person_ids: { $size: 0 } }, { person_ids: { $exists: false } }, { person_ids: null }] };
const NGAN = {
    $expr: {
        $lt: [{ $divide: [{ $subtract: ['$appearances.end_time', '$appearances.start_time'] }, 1000] }, GIAY],
    },
};

async function main() {
    const client = new MongoClient(process.env.MONGO_DB_URL);
    await client.connect();
    const db = client.db();
    const videos = db.collection('videos');
    const apps = db.collection('personappearances');

    console.log(APPLY ? '⚠️  CHẾ ĐỘ XOÁ THẬT' : '👀 Xem trước — không xoá gì cả');
    console.log('');

    // ---- 1. Lịch sử xuất hiện quá ngắn ------------------------------------
    if (!CHI_VIDEO) {
        const tong = await apps.countDocuments({});
        const n = await apps.countDocuments(NGAN);
        console.log(`Lịch sử xuất hiện: ${tong} dòng, ${n} dòng ngắn hơn ${GIAY}s -> còn ${tong - n}`);

        // Ảnh chụp và ảnh mặt của những dòng sắp xoá cũng phải dọn khỏi Cloudinary.
        const rows = await apps.find(NGAN, { projection: { capture_image_url: 1, face_image_urls: 1 } }).toArray();
        const pids = [];
        for (const r of rows) {
            const p = publicIdFromUrl(r.capture_image_url || '');
            if (p) pids.push(p);
            for (const u of r.face_image_urls || []) {
                const q = publicIdFromUrl(u);
                if (q) pids.push(q);
            }
        }
        console.log(`  · kèm ${pids.length} ảnh trên Cloudinary`);

        if (APPLY) {
            for (let i = 0; i < pids.length; i += BATCH) {
                await cloudinary.api.delete_resources(pids.slice(i, i + BATCH), { resource_type: 'image' });
                process.stdout.write(`\r  · đã xoá ảnh ${Math.min(i + BATCH, pids.length)}/${pids.length}`);
            }
            if (pids.length) console.log('');
            const res = await apps.deleteMany(NGAN);
            console.log(`  ✅ đã xoá ${res.deletedCount} dòng lịch sử`);
        }
        console.log('');
    }

    // ---- 2. Video không có người ------------------------------------------
    if (!CHI_LICH_SU) {
        const tongV = await videos.countDocuments({});
        const rows = await videos.find(RONG, { projection: { video_url: 1, video_bytes: 1 } }).toArray();
        const mb = Math.round(rows.reduce((s, r) => s + (r.video_bytes || 0), 0) / 1024 / 1024);
        console.log(`Video: ${tongV} đoạn, ${rows.length} đoạn KHÔNG có người (${mb} MB) -> còn ${tongV - rows.length}`);

        // Kiểm tra lại ngay trước khi xoá: không dòng lịch sử nào được trỏ vào đây.
        const ids = rows.map((r) => r._id);
        let treo = 0;
        for (let i = 0; i < ids.length; i += 500) {
            treo += await apps.countDocuments({ video_id: { $in: ids.slice(i, i + 500) } });
        }
        console.log(`  · số dòng lịch sử đang trỏ tới chúng: ${treo}`);
        if (treo > 0) {
            console.log('  ❌ DỪNG: có dòng lịch sử phụ thuộc. Xoá sẽ làm mất ngữ cảnh của chúng.');
            await client.close();
            process.exit(1);
        }

        if (APPLY) {
            const pids = rows.map((r) => publicIdFromUrl(r.video_url || '')).filter(Boolean);
            for (let i = 0; i < pids.length; i += BATCH) {
                await cloudinary.api.delete_resources(pids.slice(i, i + BATCH), { resource_type: 'video' });
                process.stdout.write(`\r  · đã xoá trên Cloudinary ${Math.min(i + BATCH, pids.length)}/${pids.length}`);
            }
            if (pids.length) console.log('');
            const res = await videos.deleteMany(RONG);
            console.log(`  ✅ đã xoá ${res.deletedCount} bản ghi video`);
        }
    }

    await client.close();
    if (!APPLY) console.log('\nChạy lại với --apply để xoá thật.');
}

main().catch((e) => {
    console.error('LỖI:', e.message || e);
    process.exit(1);
});
