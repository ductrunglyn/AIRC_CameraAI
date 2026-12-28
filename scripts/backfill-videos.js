#!/usr/bin/env node
/**
 * Đẩy nốt lên Cloudinary những đoạn video còn nằm lại trên đĩa.
 *
 * Bối cảnh: khi đường upload trong `modules/storage/main.py` ném lỗi, file mp4
 * nằm lại trong `videos/` còn bản ghi `videos` trong MongoDB thì trống `video_url`
 * (trang Video List hiện "Unavailable"). Script này ghép hai thứ đó lại.
 *
 * Ghép bằng THỜI GIAN, vì tên file không mang mã bản ghi: mỗi đoạn dài đúng
 * SEGMENT_SECONDS giây, nên thời điểm sửa file lần cuối (lúc đóng file) xấp xỉ
 * `start_time + SEGMENT_SECONDS`. Chỉ nhận khi có ĐÚNG MỘT bản ghi khớp trong
 * khoảng dung sai — mập mờ thì bỏ qua và báo ra, không đoán bừa.
 *
 * Lưu ý: đặt tên file dạng `<epoch>_segment_N.mp4` thì lấy mốc thời gian từ tên,
 * dùng cho file đã được chuyển sang thư mục khác (mtime có thể đã đổi).
 *
 * Dùng:
 *   node scripts/backfill-videos.js                     # xem trước, không đẩy
 *   node scripts/backfill-videos.js --apply             # đẩy thật
 *   node scripts/backfill-videos.js --apply --dir videos_pending
 *
 * Biến môi trường:
 *   BACKFILL_DIR       thư mục chứa file (mặc định videos_pending)
 *   SEGMENT_SECONDS    độ dài mỗi đoạn (mặc định 10)
 *   MATCH_TOLERANCE    dung sai ghép, giây (mặc định 8)
 */

const fs = require('fs');
const path = require('path');
const BE = path.join(__dirname, '..', 'backend');
require(path.join(BE, 'node_modules/dotenv')).config({ path: path.join(BE, '.env') });
const { MongoClient, ObjectId } = require(path.join(BE, 'node_modules/mongodb'));
const cloudinary = require(path.join(BE, 'node_modules/cloudinary')).v2;

const APPLY = process.argv.includes('--apply');
const dirArgIndex = process.argv.indexOf('--dir');
const DIR = dirArgIndex !== -1 ? process.argv[dirArgIndex + 1] : process.env.BACKFILL_DIR || 'videos_pending';
const SEGMENT_SECONDS = Number(process.env.SEGMENT_SECONDS || 10);
const TOLERANCE_MS = Number(process.env.MATCH_TOLERANCE || 8) * 1000;

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

/** Thời điểm đoạn video kết thúc, tính bằng ms. */
function closedAt(dir, name) {
    const fromName = /^(\d{10})_/.exec(name);
    if (fromName) return Number(fromName[1]) * 1000;
    return fs.statSync(path.join(dir, name)).mtimeMs;
}

async function main() {
    if (!fs.existsSync(DIR)) {
        console.log(`Không có thư mục ${DIR} — không có gì để đẩy.`);
        return;
    }
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.mp4')).sort();
    if (!files.length) {
        console.log(`${DIR} trống — không có gì để đẩy.`);
        return;
    }

    const client = new MongoClient(process.env.MONGO_DB_URL);
    await client.connect();
    const videos = client.db().collection('videos');

    // Chỉ xét những bản ghi đang thiếu video_url — đó mới là chỗ cần vá.
    const candidates = await videos
        .find({ $or: [{ video_url: '' }, { video_url: null }, { video_url: { $exists: false } }] })
        .project({ _id: 1, start_time: 1, end_time: 1 })
        .toArray();

    console.log(`File cần đẩy      : ${files.length}`);
    console.log(`Bản ghi thiếu URL : ${candidates.length}`);
    console.log(`Dung sai ghép     : ±${TOLERANCE_MS / 1000}s\n`);

    const used = new Set();
    let uploaded = 0;
    let skipped = 0;

    for (const name of files) {
        const filePath = path.join(DIR, name);
        const endMs = closedAt(DIR, name);
        const wantStart = endMs - SEGMENT_SECONDS * 1000;

        const matches = candidates.filter((row) => {
            if (used.has(String(row._id))) return false;
            const start = row.start_time instanceof Date ? row.start_time.getTime() : Date.parse(row.start_time);
            return Math.abs(start - wantStart) <= TOLERANCE_MS;
        });

        if (matches.length !== 1) {
            console.log(`  ⏭  ${name} — ${matches.length === 0 ? 'không tìm được bản ghi khớp' : `khớp ${matches.length} bản ghi, không dám đoán`}`);
            skipped += 1;
            continue;
        }

        const row = matches[0];
        const sizeMB = (fs.statSync(filePath).size / 1048576).toFixed(1);
        if (!APPLY) {
            console.log(`  →  ${name} (${sizeMB} MB) → video ${row._id} (${new Date(row.start_time).toISOString()})`);
            used.add(String(row._id));
            uploaded += 1;
            continue;
        }

        try {
            const res = await cloudinary.uploader.upload(filePath, { resource_type: 'video' });
            const url = res.secure_url.replace('/upload/', '/upload/f_auto/');
            await videos.updateOne(
                { _id: new ObjectId(row._id) },
                { $set: { video_url: url, end_time: new Date(endMs) } }
            );
            fs.unlinkSync(filePath);
            used.add(String(row._id));
            uploaded += 1;
            console.log(`  ✅ ${name} (${sizeMB} MB) → ${row._id}`);
        } catch (e) {
            skipped += 1;
            console.log(`  ❌ ${name}: ${e.message}`);
        }
    }

    console.log(`\n${APPLY ? 'Đã đẩy' : 'Sẽ đẩy'}: ${uploaded} | Bỏ qua: ${skipped}`);
    if (!APPLY) console.log('Chạy lại kèm --apply để thực hiện thật.');
    await client.close();
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
