#!/usr/bin/env node
/**
 * Tạo chỉ mục cho các bảng lớn.
 *
 * Chỉ mục KHÔNG phải là mã (person_code, camera_code…). Mã là một trường dữ liệu
 * mà con người đọc; chỉ mục là một cấu trúc tra cứu mà cơ sở dữ liệu dùng để khỏi
 * phải quét toàn bộ bảng. Hai thứ có liên quan ở chỗ: một trường được khai báo
 * `unique: true` thì Mongoose tự tạo chỉ mục duy nhất cho nó — nên các bảng danh
 * mục đã có sẵn chỉ mục theo mã. Còn bốn bảng lớn dưới đây thì không có gì cả
 * ngoài chỉ mục _id mặc định.
 *
 * Ở quy mô hiện tại (vài trăm bản ghi) không ai nhận ra khác biệt. Một camera chạy
 * liên tục sinh khoảng 10.000 lượt xuất hiện mỗi tháng; đến vài trăm nghìn bản ghi
 * thì mỗi lần mở trang danh sách hay vẽ biểu đồ là một lần quét toàn bảng.
 *
 * Chạy:  node scripts/ensure-indexes.js          xem trước
 *        node scripts/ensure-indexes.js --apply  tạo thật
 */

// Nạp thư viện từ node_modules của backend: thư mục gốc dự án không có
// node_modules riêng, và Node tìm gói theo vị trí TỆP SCRIPT chứ không theo thư
// mục đang đứng. Cùng cách mà scripts/cleanup-cloudinary.js đang dùng.
const path = require('path');
const BE = path.join(__dirname, '..', 'backend');
require(path.join(BE, 'node_modules/dotenv')).config({ path: path.join(BE, '.env') });
const { MongoClient } = require(path.join(BE, 'node_modules/mongodb'));

const APPLY = process.argv.includes('--apply');

// Mỗi chỉ mục kèm lý do tồn tại. Chỉ mục không giải thích được vì sao có mặt thì
// sau này không ai dám xoá, và chỉ mục thừa làm chậm mọi thao tác ghi.
const INDEXES = [
    {
        collection: 'personappearances',
        spec: { video_id: 1 },
        name: 'idx_video',
        why: 'trang Video List mở chi tiết một video rồi liệt kê lượt xuất hiện của nó',
    },
    // TÊN TRƯỜNG PHẢI KHỚP VỚI TÀI LIỆU THẬT.
    //
    // Hai chỉ mục dưới đây trước kia dựng trên `appearance_time` — một trường
    // KHÔNG TỒN TẠI trong bất kỳ tài liệu nào (đo 27/8/2026: 0/525). Chúng nằm
    // đó chiếm chỗ, làm chậm mọi lượt ghi, và không đỡ được truy vấn nào: trang
    // danh sách quét toàn bộ bảng để lấy 10 dòng.
    //
    // Không ai phát hiện vì MongoDB không hề báo lỗi khi tạo chỉ mục cho một
    // trường không có, và ở vài trăm bản ghi thì quét toàn bảng vẫn xong trong
    // 1ms. Đo trên bản sao 100.000 bản ghi: 19ms quét toàn bảng so với 1ms có
    // chỉ mục, và khoảng cách đó giãn tuyến tính theo số bản ghi.
    {
        collection: 'personappearances',
        spec: { person_id: 1, created_at: -1 },
        name: 'idx_person_time',
        why: 'tra lịch sử xuất hiện của một người theo thời gian, và biểu đồ theo người',
    },
    {
        collection: 'personappearances',
        spec: { created_at: -1 },
        name: 'idx_time',
        why: 'trang danh sách sắp xếp mới nhất trước; mọi biểu đồ lọc theo khoảng thời gian',
    },
    {
        collection: 'personappearances',
        spec: { 'appearances.start_time': -1 },
        name: 'idx_appearance_start',
        why: 'báo cáo 24h lọc theo appearances.start_time / end_time, không phải created_at',
    },
    {
        collection: 'videos',
        spec: { created_at: -1 },
        name: 'idx_created',
        why: 'trang Video List sắp xếp theo created_at, không phải start_time',
    },
    {
        collection: 'videos',
        spec: { 'camera.camera_id': 1, start_time: -1 },
        name: 'idx_camera_time',
        why: 'lọc video theo camera và khoảng thời gian — bộ lọc chính của trang Video List',
    },
    {
        collection: 'videos',
        spec: { start_time: -1 },
        name: 'idx_start_time',
        why: 'script dọn Cloudinary sắp xếp theo start_time để tìm video cũ nhất',
    },
    {
        collection: 'images',
        spec: { person_id: 1 },
        name: 'idx_person',
        why: 'nạp bộ ảnh khuôn mặt của một người lúc huấn luyện và lúc duyệt',
    },
    {
        collection: 'accesshistories',
        spec: { created_at: -1 },
        name: 'idx_created',
        why: 'trang lịch sử truy cập luôn xem theo thứ tự thời gian',
    },
];

(async () => {
    const client = new MongoClient(process.env.MONGO_DB_URL);
    await client.connect();
    const db = client.db();

    console.log(APPLY ? 'TẠO CHỈ MỤC' : 'XEM TRƯỚC (thêm --apply để tạo thật)');
    console.log('');

    for (const ix of INDEXES) {
        const col = db.collection(ix.collection);
        const existing = await col.indexes();
        const has = existing.some((e) => e.name === ix.name);
        const count = await col.countDocuments({});

        if (has) {
            console.log(`  ✓ đã có   ${ix.collection}.${ix.name}`);
            continue;
        }

        if (!APPLY) {
            console.log(`  + sẽ tạo  ${ix.collection}.${ix.name}  (${count} bản ghi)`);
            console.log(`            ${ix.why}`);
            continue;
        }

        // background: true để không khoá bảng khi tạo trên dữ liệu lớn.
        await col.createIndex(ix.spec, { name: ix.name, background: true });
        console.log(`  + đã tạo  ${ix.collection}.${ix.name}  (${count} bản ghi)`);
        console.log(`            ${ix.why}`);
    }

    console.log('');
    console.log('Chỉ mục hiện có trên các bảng lớn:');
    for (const name of ['videos', 'personappearances', 'images', 'accesshistories']) {
        const ixs = (await db.collection(name).indexes()).map((i) => i.name);
        console.log(`  ${name.padEnd(20)} ${ixs.join(', ')}`);
    }

    await client.close();
})().catch((e) => {
    console.error('LỖI:', e.message);
    process.exit(1);
});
