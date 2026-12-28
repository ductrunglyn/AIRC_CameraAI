/**
 * Kiểm thử các RÀNG BUỘC PHỤ THUỘC của frontend.
 *
 * Những lỗi này không lộ ra khi biên dịch — chúng chỉ nổ lúc chạy, trong trình
 * duyệt, với thông báo dẫn người sửa đi sai hướng. Kiểm ở đây rẻ hơn nhiều.
 */

const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const FE = path.join(__dirname, '..', 'frontend');

describe('Phụ thuộc frontend', () => {
    /**
     * LỖI THẬT (13-14/8): face-api.js 0.20 kéo về HAI bản @tensorflow/tfjs-core
     * (1.2.2 mà nó ghim, và 1.7.4 mà tfjs-image-recognition-base đòi). Engine của
     * bản này gọi hàm trên backend của bản kia và vỡ với
     * "Lt.makeTensor is not a function".
     *
     * Thông báo lỗi trên giao diện lại là "Không tải được mô hình đo góc mặt", nên
     * đã mất hai vòng điều tra đi tìm nhầm ở phía tệp trọng số và middleware.
     */
    test('chỉ có ĐÚNG MỘT bản @tensorflow/tfjs-core', () => {
        const found = [];
        const walk = (dir, depth) => {
            if (depth > 4) return;
            let entries;
            try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
            for (const e of entries) {
                if (!e.isDirectory()) continue;
                const full = path.join(dir, e.name);
                if (e.name === 'tfjs-core' && path.basename(dir) === '@tensorflow') {
                    const pkg = path.join(full, 'package.json');
                    if (fs.existsSync(pkg)) {
                        found.push(`${JSON.parse(fs.readFileSync(pkg, 'utf8')).version} @ ${path.relative(FE, full)}`);
                    }
                    continue;
                }
                walk(full, depth + 1);
            }
        };
        walk(path.join(FE, 'node_modules'), 0);

        assert.equal(
            found.length, 1,
            `phải có đúng 1 bản tfjs-core, tìm thấy ${found.length}: ${found.join(' | ')}. ` +
            'Nhiều hơn 1 nghĩa là face-api.js bị tụt về 0.20 — chạy: npm install face-api.js@^0.22.2'
        );
    });

    test('face-api.js phải từ bản 0.22 trở lên', () => {
        const v = JSON.parse(
            fs.readFileSync(path.join(FE, 'node_modules', 'face-api.js', 'package.json'), 'utf8')
        ).version;
        const [major, minor] = v.split('.').map(Number);
        assert.ok(
            major > 0 || minor >= 22,
            `face-api.js ${v} quá cũ. Bản 0.22 mới gộp tfjs-image-recognition-base vào trong.`
        );
    });

    /**
     * LỖI THẬT (13/8): thư mục public/models bị gitignore nên máy mới clone về là
     * thiếu trọng số, và lỗi hiện ra y hệt lỗi tfjs ở trên.
     */
    test('có đủ tệp trọng số face-api', (t) => {
        // CI cài với --ignore-scripts nên không tải trọng số.
        if (process.env.CI) return t.skip('CI không tải trọng số');
        const dir = path.join(FE, 'public', 'models', 'face-api');
        for (const f of [
            'tiny_face_detector_model-weights_manifest.json',
            'tiny_face_detector_model-shard1',
            'face_landmark_68_model-weights_manifest.json',
            'face_landmark_68_model-shard1',
        ]) {
            assert.ok(
                fs.existsSync(path.join(dir, f)),
                `thiếu ${f} — chạy: npm run download-face-models`
            );
        }
    });

    /**
     * LỖI THẬT (13/8 và 17/8): middleware chuyển hướng mọi đường dẫn không nằm
     * trong danh sách loại trừ. Thiếu `models` thì trọng số bị đá sang trang đăng
     * nhập và face-api nhận HTML thay vì JSON. Thiếu `healthz` thì công cụ giám
     * sát nhận 307 và tưởng frontend vẫn khoẻ.
     */
    test('middleware loại trừ models và healthz', () => {
        const src = fs.readFileSync(path.join(FE, 'middleware.ts'), 'utf8');
        const matcher = src.match(/matcher:\s*\[([^\]]+)\]/)?.[1] || '';
        for (const p of ['models', 'healthz', 'api']) {
            assert.ok(matcher.includes(p), `matcher phải loại trừ '${p}'`);
        }
    });

    /**
     * LỖI THẬT (15/8): biến NEXT_PUBLIC_* bị nướng cứng vào bundle lúc build. Khi
     * nó chứa tên miền tunnel tạm, Cloudflare thu hồi tên miền là cả trang web
     * chết, và triệu chứng nhìn giống hệt "mất hết dữ liệu".
     */
    test('API base URL không được là tên miền tunnel tạm', (t) => {
        // Trên CI không có .env (nằm ngoài git) nên không có gì để kiểm.
        if (!fs.existsSync(path.join(FE, '.env'))) return t.skip('không có frontend/.env');
        const env = fs.readFileSync(path.join(FE, '.env'), 'utf8');
        const line = env.split('\n').find((l) => /^\s*NEXT_PUBLIC_API_BASE_URL\s*=/.test(l)) || '';
        assert.ok(
            !line.includes('trycloudflare.com'),
            'NEXT_PUBLIC_API_BASE_URL đang trỏ vào tunnel tạm. Tên miền này bị thu hồi ' +
            'định kỳ và giá trị đã bị nướng vào bundle. Dùng đường dẫn tương đối /api.'
        );
    });
});
