const fs = require('fs');
const path = require('path');
const https = require('https');
const { promisify } = require('util');

const mkdir = promisify(fs.mkdir);
const writeFile = promisify(fs.writeFile);

// Đường dẫn đến thư mục models trong dự án
const modelsDir = path.join(process.cwd(), 'public', 'models', 'face-api');

// Danh sách các mô hình cần tải
const models = [
    'ssd_mobilenetv1_model-shard1',
    'ssd_mobilenetv1_model-shard2',
    'ssd_mobilenetv1_model-weights_manifest.json',

    'face_landmark_68_model-shard1',
    'face_landmark_68_model-weights_manifest.json',

    'face_landmark_68_tiny_model-shard1',
    'face_landmark_68_tiny_model-weights_manifest.json',

    'face_recognition_model-shard1',
    'face_recognition_model-shard2',
    'face_recognition_model-weights_manifest.json',

    'tiny_face_detector_model-shard1',
    'tiny_face_detector_model-weights_manifest.json',

    'face_expression_model-shard1',
    'face_expression_model-weights_manifest.json',

    'age_gender_model-shard1',
    'age_gender_model-weights_manifest.json'
];

// Base URL của repository face-api.js weights
const baseUrl = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';

/**
 * Tải một file từ URL và lưu vào đường dẫn đích
 * @param {string} url - URL của file cần tải
 * @param {string} dest - Đường dẫn đích để lưu file
 * @returns {Promise<void>}
 */
function downloadFile(url, dest) {
    return new Promise((resolve, reject) => {
        // Bo qua file da co, de chay lai (hoac chay tu dong sau npm install) khong
        // phai tai lai 15 MB moi lan.
        if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
            console.log(`Da co san, bo qua: ${path.basename(dest)}`);
            resolve();
            return;
        }
        const file = fs.createWriteStream(dest);
        console.log(`Đang tải ${url}...`);

        https
            .get(url, (response) => {
                if (response.statusCode !== 200) {
                    reject(new Error(`Lỗi khi tải file, status code: ${response.statusCode}`));
                    return;
                }

                response.pipe(file);

                file.on('finish', () => {
                    file.close();
                    console.log(`Đã tải xong: ${dest}`);
                    resolve();
                });
            })
            .on('error', (err) => {
                fs.unlink(dest, () => {}); // Xóa file nếu có lỗi
                reject(err);
            });

        file.on('error', (err) => {
            fs.unlink(dest, () => {}); // Xóa file nếu có lỗi
            reject(err);
        });
    });
}

/**
 * Tạo thư mục models và tải tất cả các mô hình
 */
async function downloadModels() {
    try {
        // Kiểm tra và tạo thư mục nếu chưa tồn tại
        if (!fs.existsSync(modelsDir)) {
            console.log(`Đang tạo thư mục: ${modelsDir}`);
            await mkdir(modelsDir, { recursive: true });
        }

        // Tải từng mô hình
        const downloadPromises = models.map((model) => {
            const url = `${baseUrl}/${model}`;
            const dest = path.join(modelsDir, model);
            return downloadFile(url, dest);
        });

        // Đợi tất cả các mô hình được tải xong
        await Promise.all(downloadPromises);

        console.log('Đã tải xong tất cả các mô hình face-api.js!');
        console.log(`Các mô hình đã được lưu vào: ${modelsDir}`);

        // Tạo file README.md trong thư mục models
        const readmeContent = `# Face-API.js Models

Thư mục này chứa các mô hình được sử dụng bởi thư viện face-api.js.

Các mô hình được tải tự động từ repository chính thức: https://github.com/justadudewhohacks/face-api.js

## Danh sách mô hình

${models.map((model) => `- ${model}`).join('\n')}

## Cách sử dụng

\`\`\`typescript
// Đường dẫn đến thư mục chứa các mô hình
const MODEL_URL = '/models/face-api';

// Tải các mô hình
await Promise.all([
  faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
  faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
  faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
]);
\`\`\`
`;

        await writeFile(path.join(modelsDir, 'README.md'), readmeContent);
        console.log('Đã tạo file README.md');
    } catch (error) {
        console.error('Lỗi khi tải mô hình:', error);
        process.exit(1);
    }
}

// Thực thi hàm tải mô hình
downloadModels();
