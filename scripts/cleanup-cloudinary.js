#!/usr/bin/env node
/**
 * Xoá các đoạn video cũ trên Cloudinary để chạy camera liên tục nhiều ngày mà
 * không lấp đầy gói miễn phí 25 GB.
 *
 * Cách hoạt động: tìm trong MongoDB những bản ghi `videos` có `video_url` và cũ
 * hơn RETENTION_DAYS, xoá tài nguyên tương ứng trên Cloudinary, rồi xoá trường
 * `video_url` trong bản ghi.
 *
 * Vòng đời một bản ghi video, hai chặng:
 *
 *   Chặng 1 — THEO DUNG LƯỢNG, không theo ngày.
 *     Khi Cloudinary vượt USAGE_LIMIT_PERCENT (mặc định 65%) thì xoá dần video
 *     CŨ NHẤT cho tới khi xuống dưới mức mục tiêu. Video mới luôn vào được, cái
 *     cũ nhất bị đẩy ra — nên bộ nhớ không bao giờ đầy, và cũng không xoá oan
 *     video mới chỉ vì nó đủ "già".
 *     Bản ghi vẫn còn -> Video List hiện "Unavailable", thống kê còn nguyên.
 *
 *   Chặng 2 — theo ngày.
 *     > PURGE_DAYS (mặc định 7) thì xoá luôn bản ghi cho danh sách gọn lại.
 *
 * Vì sao xoá bản ghi `videos` mà biểu đồ vẫn nguyên: toàn bộ thống kê trên trang
 * Tổng quan được tổng hợp từ collection `personappearances` (xem
 * modules/report/services/*.report.service.ts), và collection đó đã sao sẵn
 * person_info, behaviors, severity vào từng dòng nên không cần join sang `videos`.
 *
 * Chặng 2 chỉ đụng vào bản ghi ĐÃ mất video_url — không bao giờ xoá dòng còn xem
 * lại được, kể cả khi nó rất cũ.
 *
 * `personappearances` mặc định GIỮ NGUYÊN: đó chính là số liệu thống kê. Sau khi
 * bản ghi video bị xoá thì `video_id` của chúng trỏ vào chỗ trống — cột Video ID
 * ở trang Person Appearances chỉ là mã tham chiếu nên không hỏng gì.
 *
 * Dùng:
 *   node scripts/cleanup-cloudinary.js              # xem trước, không xoá
 *   node scripts/cleanup-cloudinary.js --apply      # xoá thật, chạy một lần
 *   node scripts/cleanup-cloudinary.js --apply --loop   # chạy lại mỗi giờ
 *
 * Biến môi trường:
 *   USAGE_LIMIT_PERCENT   % dung lượng Cloudinary bắt đầu dọn (mặc định 65)
 *   USAGE_TARGET_PERCENT  dọn xuống tới mức này (mặc định ngưỡng - 5)
 *   ORPHAN_HOURS          số giờ rồi xoá bản ghi không có video (mặc định 1)
 *   PURGE_DAYS            giữ lại cho tương thích ngược, chặng 2 dùng ORPHAN_HOURS
 *   PURGE_IMAGES     "true" thì xoá luôn ảnh chụp của các lượt xuất hiện cùng tuổi
 *   CLEANUP_INTERVAL_HOURS  chu kỳ khi dùng --loop (mặc định 1)
 */

const path = require('path');
const BE = path.join(__dirname, '..', 'backend');
require(path.join(BE, 'node_modules/dotenv')).config({ path: path.join(BE, '.env') });
const { MongoClient } = require(path.join(BE, 'node_modules/mongodb'));
const cloudinary = require(path.join(BE, 'node_modules/cloudinary')).v2;

const APPLY = process.argv.includes('--apply');
const LOOP = process.argv.includes('--loop');
// Ngưỡng dung lượng: vượt quá thì xoá dần video CŨ NHẤT cho tới khi xuống dưới.
// Gói Free của Cloudinary tính theo CREDIT (25 credit; 1 credit ~ 1 GB lưu trữ),
// và api.usage() không trả về storage.limit — nên phải bám vào credits.used_percent
// mới ra đúng "phần trăm bộ nhớ thực có".
const USAGE_LIMIT_PERCENT = Number(process.env.USAGE_LIMIT_PERCENT || 65);
// Xoá xuống thấp hơn ngưỡng một chút để không phải dọn lại ngay lần sau.
const USAGE_TARGET_PERCENT = Number(process.env.USAGE_TARGET_PERCENT ?? (USAGE_LIMIT_PERCENT - 5));
const PURGE_DAYS = Number(process.env.PURGE_DAYS ?? 7);
// Bản ghi không có video giờ luôn là rác (bản ghi chỉ được tạo sau khi upload
// xong), nên quét sớm thay vì đợi hết PURGE_DAYS. Vẫn để một giờ ân hạn để không
// đụng vào bản ghi mà máy chủ AI vừa tạo và đang gắn metadata dở.
const ORPHAN_HOURS = Number(process.env.ORPHAN_HOURS ?? 1);
// Chặng 3 phải bật rõ ràng bằng --orphans: nó xoá thẳng trên Cloudinary, không
// lấy lại được, nên không để nó tự chạy kèm vòng dọn định kỳ.
const ORPHANS = process.argv.includes('--orphans');
const ORPHAN_ASSET_HOURS = Number(process.env.ORPHAN_ASSET_HOURS ?? 24);
// Không bao giờ đụng vào hai thư mục này dù chúng có vẻ mồ côi:
//   face_enrollment/ — video khuôn mặt đang chờ duyệt
//   people_images/   — ảnh khuôn mặt dùng để train lại mô hình
const KEEP_PREFIXES = (process.env.KEEP_PREFIXES ?? 'face_enrollment/,people_images/')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const PURGE_IMAGES = process.env.PURGE_IMAGES === 'true';
const INTERVAL_H = Number(process.env.CLEANUP_INTERVAL_HOURS || 1);
const BATCH = 100; // Cloudinary nhận tối đa 100 public_id mỗi lần xoá

/**
 * Rút public_id từ URL Cloudinary.
 * https://res.cloudinary.com/<cloud>/video/upload/f_auto/v1786524844/abc123.mp4 -> abc123
 * Có thể kèm thư mục: .../v123/folder/abc.mp4 -> folder/abc
 */
function publicIdFromUrl(url) {
    try {
        const p = new URL(url).pathname; // /<cloud>/video/upload/f_auto/v123/abc.mp4
        const marker = '/upload/';
        const i = p.indexOf(marker);
        if (i === -1) return null;
        let rest = p.slice(i + marker.length); // f_auto/v123/abc.mp4
        // bỏ các đoạn biến đổi (f_auto, q_auto…) và đoạn phiên bản (v1234567)
        const parts = rest.split('/').filter(Boolean);
        while (parts.length && (/^[a-z]{1,3}_/.test(parts[0]) || /^v\d+$/.test(parts[0]))) parts.shift();
        if (!parts.length) return null;
        return parts.join('/').replace(/\.[^/.]+$/, '');
    } catch {
        return null;
    }
}

async function runOnce() {
    const client = new MongoClient(process.env.MONGO_DB_URL);
    await client.connect();
    const videos = client.db().collection('videos');

    // Chỉ bản ghi thực sự có tài nguyên trên Cloudinary. Nhiều bản ghi cũ có
    // video_url = "" (tạo ra nhưng upload chưa hoàn tất).
    const HAS_URL = { video_url: { $regex: '^https?://' } };
    const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

    let usage;
    try {
        usage = await cloudinary.api.usage();
    } catch (e) {
        console.error(`[${stamp}] không đọc được dung lượng Cloudinary: ${e.message}`);
        await client.close();
        return 0;
    }

    const percent = usage?.credits?.used_percent ?? 0;
    const limitCredits = usage?.credits?.limit ?? 25;
    const total = await videos.countDocuments(HAS_URL);
    console.log(
        `[${stamp}] Cloudinary ${percent.toFixed(1)}% / ngưỡng ${USAGE_LIMIT_PERCENT}% ` +
        `| ${(usage.storage.usage / 1073741824).toFixed(2)} GB | video có URL: ${total}`
    );

    if (percent < USAGE_LIMIT_PERCENT) {
        await client.close();
        return 0;
    }

    // Số byte cần giải phóng để về mức mục tiêu. 1 credit ~ 1 GB lưu trữ.
    let bytesToFree = ((percent - USAGE_TARGET_PERCENT) / 100) * limitCredits * 1073741824;

    // TRẦN MỖI LƯỢT — con số `percent` ở trên là số ĐÃ ĐƯỢC CACHE.
    //
    // api.usage() của Cloudinary không phản ánh ngay việc vừa xoá; nó trễ hàng
    // chục phút. Ngày 27/8/2026 tôi xoá tay 4 GB video không có người rồi bật
    // lại người dọn ngay: nó đọc được 83,1% (số cũ, chưa trừ 4 GB vừa xoá),
    // tính ra "cần giải phóng 5919 MB" và xoá sạch 747 đoạn video — toàn bộ
    // video CÓ NGƯỜI của cả hệ thống, vĩnh viễn. Dung lượng thật lúc đó chỉ
    // khoảng 30%, đáng lẽ không được xoá một byte nào.
    //
    // Trần này không sửa được độ trễ của Cloudinary, nhưng chặn thiệt hại ở một
    // lượt: chạy mỗi giờ nên vẫn hội tụ, mà một lần đọc sai không thể quét sạch
    // kho. Đây là loại lỗi mà "đúng dần qua nhiều lượt" an toàn hơn nhiều so với
    // "đúng ngay lượt đầu".
    const TRAN_MOI_LUOT = Number(process.env.MAX_FREE_PER_RUN_MB || 1024) * 1048576;
    if (bytesToFree > TRAN_MOI_LUOT) {
        console.log(
            `  ⚠️ cần giải phóng ${(bytesToFree / 1048576).toFixed(0)} MB nhưng trần mỗi lượt là ` +
            `${(TRAN_MOI_LUOT / 1048576).toFixed(0)} MB — chỉ xoá tới trần, lượt sau tính lại.`
        );
        bytesToFree = TRAN_MOI_LUOT;
    }
    console.log(`  cần giải phóng khoảng ${(bytesToFree / 1048576).toFixed(0)} MB`);

    // Cũ nhất trước — đúng nghĩa "một video mới vào thì đẩy video cũ nhất ra".
    const oldest = await videos
        .find(HAS_URL)
        .project({ _id: 1, video_url: 1, video_bytes: 1, start_time: 1 })
        .sort({ start_time: 1 })
        .limit(2000)
        .toArray();

    let freed = 0;
    let deleted = 0;
    const batch = [];

    for (const doc of oldest) {
        if (freed >= bytesToFree) break;
        const pid = publicIdFromUrl(doc.video_url);
        if (!pid) continue;

        // Kích thước lưu sẵn lúc upload; bản ghi cũ chưa có thì hỏi Cloudinary.
        let bytes = doc.video_bytes;
        if (!bytes) {
            try {
                bytes = (await cloudinary.api.resource(pid, { resource_type: 'video' })).bytes;
            } catch {
                bytes = 2 * 1048576; // ước lượng, tổng thể vẫn hội tụ
            }
        }
        batch.push({ _id: doc._id, pid });
        freed += bytes;
        deleted += 1;
    }

    if (!batch.length) {
        console.log('  không có video nào để xoá.');
        await client.close();
        return 0;
    }

    if (!APPLY) {
        console.log(`  (xem trước) sẽ xoá ${deleted} video cũ nhất, ~${(freed / 1048576).toFixed(0)} MB`);
        batch.slice(0, 5).forEach((b) => console.log(`    ${b.pid}`));
        await client.close();
        return 0;
    }

    let done = 0;
    for (let i = 0; i < batch.length; i += BATCH) {
        const chunk = batch.slice(i, i + BATCH);
        try {
            await cloudinary.api.delete_resources(chunk.map((c) => c.pid), { resource_type: 'video' });
            // Xoá luôn bản ghi, không chỉ bỏ URL.
            //
            // Trước đây chặng này giữ lại dòng để còn metadata, nhưng dòng đó hiện
            // lên Video List là "Không có sẵn" — bấm vào không xem được gì, chỉ gây
            // khó hiểu. Thống kê trên trang Tổng quan lấy từ personappearances nên
            // không hụt số liệu; những dòng đó vẫn nguyên vẹn.
            await videos.deleteMany({ _id: { $in: chunk.map((c) => c._id) } });
            done += chunk.length;
        } catch (e) {
            console.error(`  lỗi khi xoá lô ${i / BATCH + 1}: ${e.message}`);
        }
    }
    console.log(`  đã xoá ${done} video cũ nhất (~${(freed / 1048576).toFixed(0)} MB)`);

    await client.close();
    return done;
}

/**
 * Chặng 2 — xoá những bản ghi `videos` KHÔNG có video ("Không có sẵn").
 *
 * Điều kiện "không còn video_url" là chốt an toàn: dòng nào còn xem lại được thì
 * không bao giờ bị xoá, dù cũ đến đâu. Ngưỡng tuổi chỉ còn ORPHAN_HOURS (1 giờ)
 * thay vì 7 ngày, vì từ nay bản ghi chỉ sinh ra sau khi video đã lên Cloudinary —
 * một dòng không có video nghĩa là hỏng thật, giữ lại một tuần chẳng để làm gì.
 */
async function purgeOldRecords() {
    if (!ORPHAN_HOURS && !PURGE_DAYS) return 0;

    const cutoff = new Date(Date.now() - ORPHAN_HOURS * 3600_000);
    const client = new MongoClient(process.env.MONGO_DB_URL);
    await client.connect();
    const db = client.db();
    const videos = db.collection('videos');
    const appearances = db.collection('personappearances');

    // Ngược lại với HAS_URL: rỗng, null, hoặc không có trường.
    const NO_URL = { $or: [{ video_url: '' }, { video_url: null }, { video_url: { $exists: false } }] };
    // start_time là thời điểm quay; created_at có thể thiếu ở bản ghi cũ.
    const OLD = { $or: [{ start_time: { $lt: cutoff } }, { created_at: { $lt: cutoff } }] };

    // PHẢI dùng $and. Viết { ...NO_URL, ...OLD } thì hai object cùng có khoá "$or",
    // object sau ĐÈ object trước, nên điều kiện "không có video_url" biến mất và
    // bộ lọc chỉ còn mỗi điều kiện tuổi — xoá nhầm cả bản ghi còn xem lại được.
    const doomed = await videos.find({ $and: [NO_URL, OLD] }).project({ _id: 1 }).toArray();
    console.log(`  chặng 2: bản ghi không có video, quá ${ORPHAN_HOURS}h -> ${doomed.length} bản ghi`);

    if (!doomed.length) {
        await client.close();
        return 0;
    }

    if (!APPLY) {
        console.log('  (xem trước — thêm --apply để xoá thật)');
        await client.close();
        return 0;
    }

    const ids = doomed.map((d) => d._id);

    // Tuỳ chọn: dọn nốt ảnh chụp trên Cloudinary của các lượt xuất hiện tương ứng.
    // Dòng dữ liệu vẫn giữ để biểu đồ không hụt, chỉ bỏ đường dẫn ảnh.
    if (PURGE_IMAGES) {
        const rows = await appearances
            .find({ video_id: { $in: ids }, capture_image_url: { $regex: '^https?://' } })
            .project({ _id: 1, capture_image_url: 1 })
            .toArray();
        const pairs = rows.map((r) => ({ _id: r._id, pid: publicIdFromUrl(r.capture_image_url) })).filter((x) => x.pid);
        for (let i = 0; i < pairs.length; i += BATCH) {
            const chunk = pairs.slice(i, i + BATCH);
            try {
                await cloudinary.api.delete_resources(chunk.map((c) => c.pid), { resource_type: 'image' });
                await appearances.updateMany(
                    { _id: { $in: chunk.map((c) => c._id) } },
                    { $unset: { capture_image_url: '' } }
                );
            } catch (e) {
                console.error(`  lỗi xoá ảnh lô ${i / BATCH + 1}: ${e.message}`);
            }
        }
        if (pairs.length) console.log(`  đã xoá ${pairs.length} ảnh chụp kèm theo`);
    }

    const res = await videos.deleteMany({ _id: { $in: ids } });
    console.log(`  đã xoá hẳn ${res.deletedCount} bản ghi video`);

    await client.close();
    return res.deletedCount;
}

/**
 * Chặng 3 (chỉ chạy khi truyền --orphans) — xoá video trên Cloudinary mà KHÔNG
 * bản ghi nào còn trỏ tới.
 *
 * Chúng tích tụ mỗi lần một bản ghi bị xoá mà file trên Cloudinary thì không:
 * dung lượng vẫn bị tính, nhưng không có đường nào xem lại được nữa. Trên hệ
 * thống này chúng chiếm gần 3/4 hạn mức.
 *
 * Ba lớp bảo vệ, vì xoá trên Cloudinary là không lấy lại được:
 *   - bỏ qua mọi public_id còn được videos.video_url hoặc people.face_video_url trỏ tới
 *   - bỏ qua asset mới hơn ORPHAN_ASSET_HOURS (mặc định 24h): tránh đụng vào
 *     video vừa upload mà bản ghi đang gắn metadata dở
 *   - bỏ qua tiền tố KEEP_PREFIXES (mặc định "face_enrollment/") vì đó là dữ liệu
 *     khuôn mặt chờ duyệt, không phải video giám sát
 */
async function purgeOrphanAssets() {
    const client = new MongoClient(process.env.MONGO_DB_URL);
    await client.connect();
    const db = client.db();

    const rows = await db.collection('videos').find({ video_url: { $regex: '^https?://' } }).project({ video_url: 1 }).toArray();
    const people = await db.collection('people').find({ face_video_url: { $regex: '^https?://' } }).project({ face_video_url: 1 }).toArray();
    const knownVideos = new Set(
        [...rows.map((r) => r.video_url), ...people.map((p) => p.face_video_url)].map(publicIdFromUrl).filter(Boolean)
    );

    // Ảnh được trỏ tới từ hai nơi: bộ ảnh khuôn mặt (images) và ảnh chụp của mỗi
    // lượt xuất hiện (personappearances.capture_image_url).
    const imgRows = await db.collection('images').find({ image_url: { $regex: '^https?://' } }).project({ image_url: 1 }).toArray();
    const appRows = await db
        .collection('personappearances')
        .find({ capture_image_url: { $regex: '^https?://' } })
        .project({ capture_image_url: 1 })
        .toArray();
    const knownImages = new Set(
        [...imgRows.map((r) => r.image_url), ...appRows.map((r) => r.capture_image_url)].map(publicIdFromUrl).filter(Boolean)
    );
    await client.close();

    const cutoff = Date.now() - ORPHAN_ASSET_HOURS * 3600_000;

    const sweep = async (resourceType, known, label) => {
        const orphans = [];
        let bytes = 0;
        let cursor = null;
        do {
            const res = await cloudinary.api.resources({ resource_type: resourceType, max_results: 500, next_cursor: cursor });
            for (const r of res.resources) {
                if (known.has(r.public_id)) continue;
                if (KEEP_PREFIXES.some((p) => r.public_id.startsWith(p))) continue;
                if (new Date(r.created_at).getTime() > cutoff) continue;
                orphans.push(r.public_id);
                bytes += r.bytes || 0;
            }
            cursor = res.next_cursor;
        } while (cursor);

        const size = `${(bytes / 1073741824).toFixed(2)} GB`;
        console.log(`  chặng 3: ${label} mồ côi trên Cloudinary -> ${orphans.length} (~${size})`);
        if (!orphans.length) return 0;

        if (!APPLY) {
            console.log('  (xem trước — thêm --apply để xoá thật)');
            orphans.slice(0, 5).forEach((p) => console.log(`    ${p}`));
            return 0;
        }

        let done = 0;
        for (let i = 0; i < orphans.length; i += BATCH) {
            const chunk = orphans.slice(i, i + BATCH);
            try {
                await cloudinary.api.delete_resources(chunk, { resource_type: resourceType });
                done += chunk.length;
            } catch (e) {
                console.error(`  lỗi xoá lô ${i / BATCH + 1}: ${e.message}`);
            }
        }
        console.log(`  đã xoá ${done} ${label} mồ côi (~${size})`);
        return done;
    };

    const v = await sweep('video', knownVideos, 'video');
    const i = await sweep('image', knownImages, 'ảnh');
    return v + i;
}

(async () => {
    cloudinary.config({ secure: true }); // đọc CLOUDINARY_URL từ môi trường
    if (!process.env.CLOUDINARY_URL) {
        console.error('Thiếu CLOUDINARY_URL trong backend/.env');
        process.exit(1);
    }

    const sweep = async () => {
        await runOnce();
        await purgeOldRecords();
        if (ORPHANS) await purgeOrphanAssets();
    };

    if (!LOOP) {
        await sweep();
        return;
    }

    console.log(`Chạy định kỳ mỗi ${INTERVAL_H} giờ. Ctrl-C để dừng.`);
    for (;;) {
        try {
            await sweep();
        } catch (e) {
            console.error('Lỗi vòng dọn dẹp:', e.message);
        }
        await new Promise((r) => setTimeout(r, INTERVAL_H * 3600_000));
    }
})().catch((e) => {
    console.error('LỖI:', e.message);
    process.exit(1);
});
