import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Tạo thư mục nếu chưa có
const uploadDir = path.join(__dirname, '../../uploads/images');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Bộ lọc: chỉ cho phép file ảnh
const imageFileFilter: multer.Options['fileFilter'] = (req, file, cb) => {
  if (!file.mimetype.startsWith('image/')) {
    return cb(null, false); // từ chối file không phải ảnh
  }
  cb(null, true);
};

// Cấu hình nơi lưu + tên file
const imageStorage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    cb(null, uploadDir);
  },
  filename: function (_req, file, cb) {
    const ext = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext);
    cb(null, `${base}-${Date.now()}${ext}`);
  },
});

// Khởi tạo middleware
const uploadImage = multer({
  storage: imageStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // tối đa 5MB mỗi ảnh
  },
});

export default uploadImage;
