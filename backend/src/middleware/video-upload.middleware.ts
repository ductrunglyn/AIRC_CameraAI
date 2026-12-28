import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Video quay khuôn mặt lúc thêm người. Ghi ra đĩa rồi xoá sau khi đẩy lên
// Cloudinary — giữ trong RAM sẽ ngốn bộ nhớ với clip vài chục MB.
const uploadDir = path.join(__dirname, '../../uploads/videos');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const videoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.webm';
    cb(null, `face-${Date.now()}${ext}`);
  },
});

const uploadVideo = multer({
  storage: videoStorage,
  fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith('video/')),
  limits: { fileSize: 100 * 1024 * 1024 },
});

export default uploadVideo;
