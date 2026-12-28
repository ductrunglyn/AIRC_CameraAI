#!/usr/bin/env node
/**
 * Xoá các video "chỉ có chuyển động" (không có người) — cả bản ghi lẫn file trên
 * Cloudinary.
 *
 * Bối cảnh (2/10/2026): người dùng bỏ hẳn chế độ quay theo chuyển động, chỉ giữ
 * video có người. Lúc đó 1077/2083 video không có ai, chiếm 7,94 GB Cloudinary.
 * Máy AI từ nay không quay/tải lên đoạn không có người (modules/storage/main.py),
 * script này dọn phần tồn lại.
 *
 * Một video bị coi là "không có người" khi CẢ HAI:
 *   - không có lượt xuất hiện nào (personappearances) trỏ vào nó, và
 *   - person_ids không có ai ngoài bản ghi giữ chỗ Unknown/Guest.
 * Ngay trước khi xoá, từng video được kiểm lại điều kiện này. Bỏ qua video mới tạo
 * trong 30 phút gần đây, và file Cloudinary nào còn được bản ghi khác trỏ tới.
 *
 * Xoá trên Cloudinary là VĨNH VIỄN. Bản ghi bị xoá được sao lưu ra
 * .tunnel/xoa-video-chuyen-dong-<thời điểm>.json trước.
 *
 *   node scripts/xoa-video-chuyen-dong.js            # xem trước, không xoá gì
 *   node scripts/xoa-video-chuyen-dong.js --apply    # xoá thật
 */
const fs = require('fs');
const path = require('path');
const BE = path.join(__dirname, '..', 'backend');
require(path.join(BE, 'node_modules/dotenv')).config({ path: path.join(BE, '.env') });
const { MongoClient, ObjectId } = require(path.join(BE, 'node_modules/mongodb'));
const cloudinary = require(path.join(BE, 'node_modules/cloudinary')).v2;

const APPLY = process.argv.includes('--apply');
const BATCH = 100; // Cloudinary nhận tối đa 100 public_id mỗi lần xoá
const GRACE_MS = 30 * 60 * 1000;

// Giống scripts/cleanup-cloudinary.js
function publicIdFromUrl(url) {
    try {
        const p = new URL(url).pathname;
        const i = p.indexOf('/upload/');
        if (i === -1) return null;
        const parts = p.slice(i + 8).split('/').filter(Boolean);
        while (parts.length && (/^[a-z]{1,3}_/.test(parts[0]) || /^v\d+$/.test(parts[0]))) parts.shift();
        return parts.length ? parts.join('/').replace(/\.[^/.]+$/, '') : null;
    } catch {
        return null;
    }
}

(async () => {
    const client = new MongoClient(process.env.MONGO_DB_URL);
    await client.connect();
    const db = client.db();
    const videos = db.collection('videos');
    const appearances = db.collection('personappearances');

    const giuCho = (await db.collection('people').find({ full_name: { $in: ['Unknown', 'Guest'] } }, { projection: { _id: 1 } }).toArray()).map((p) => String(p._id));
    const coLuot = new Set((await appearances.distinct('video_id')).map(String));
    const khongCoNguoi = (v) => !coLuot.has(String(v._id)) && !(v.person_ids || []).some((p) => !giuCho.includes(String(p)));

    const tatCa = await videos.find({}, { projection: { person_ids: 1, video_url: 1, video_bytes: 1, start_time: 1, created_at: 1, video_code: 1 } }).toArray();
    const xoa = tatCa.filter((v) => khongCoNguoi(v) && !(v.created_at && Date.now() - new Date(v.created_at).getTime() < GRACE_MS));
    const urlGiu = new Set(tatCa.filter((v) => !xoa.includes(v) && v.video_url).map((v) => v.video_url));
    const faceUrl = new Set((await db.collection('people').distinct('face_video_url')).filter(Boolean));

    const coFile = xoa.filter((v) => v.video_url && !urlGiu.has(v.video_url) && !faceUrl.has(v.video_url) && publicIdFromUrl(v.video_url));
    const gb = coFile.reduce((s, v) => s + (v.video_bytes || 0), 0) / 1e9;
    const theoThang = {};
    for (const v of xoa) {
        const k = v.start_time ? new Date(v.start_time).toISOString().slice(0, 7) : '?';
        theoThang[k] = (theoThang[k] || 0) + 1;
    }
    console.log(`Tổng video: ${tatCa.length} · giữ lại (có người): ${tatCa.length - xoa.length}`);
    console.log(`Sẽ xoá: ${xoa.length} bản ghi, trong đó ${coFile.length} file Cloudinary (${gb.toFixed(2)} GB)`);
    console.log('Theo tháng:', theoThang);
    console.log('Ví dụ:', xoa.slice(0, 3).map((v) => `${v.video_code} ${v.start_time?.toISOString?.()} ${v.video_url || '(không file)'}`));

    if (!APPLY) {
        console.log('\nXem trước — chưa xoá gì. Thêm --apply để xoá thật.');
        await client.close();
        return;
    }

    const saoLuu = path.join(__dirname, '..', '.tunnel', `xoa-video-chuyen-dong-${Date.now()}.json`);
    fs.writeFileSync(saoLuu, JSON.stringify(xoa, null, 1));
    console.log(`Đã sao lưu bản ghi: ${saoLuu}`);

    // 1. Cloudinary. Chỉ xoá bản ghi khi file đã xoá được (hoặc vốn không còn).
    const daXoaFile = new Set();
    for (let i = 0; i < coFile.length; i += BATCH) {
        const nhom = coFile.slice(i, i + BATCH);
        const r = await cloudinary.api.delete_resources(nhom.map((v) => publicIdFromUrl(v.video_url)), { resource_type: 'video' });
        for (const v of nhom) {
            const kq = r.deleted?.[publicIdFromUrl(v.video_url)];
            if (kq === 'deleted' || kq === 'not_found') daXoaFile.add(String(v._id));
            else console.log(`⚠️  Không xoá được file ${v.video_url}: ${kq}`);
        }
        console.log(`Cloudinary: ${Math.min(i + BATCH, coFile.length)}/${coFile.length}`);
    }

    // 2. Bản ghi — kiểm lại điều kiện ngay trước khi xoá.
    const coLuotMoi = new Set((await appearances.distinct('video_id')).map(String));
    const ids = xoa
        .filter((v) => !coLuotMoi.has(String(v._id)))
        .filter((v) => !coFile.includes(v) || daXoaFile.has(String(v._id)))
        .map((v) => v._id);
    // Lưới đỡ: không xoá bản ghi nào có người quen trong person_ids.
    const r = await videos.deleteMany({ _id: { $in: ids }, person_ids: { $not: { $elemMatch: { $nin: giuCho.map((s) => new ObjectId(s)) } } } });
    console.log(`Đã xoá ${r.deletedCount} bản ghi video, ${daXoaFile.size} file Cloudinary.`);
    await client.close();
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
