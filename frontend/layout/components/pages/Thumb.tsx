'use client';

import React, { useState } from 'react';
import { Image } from 'primereact/image';

/** Ô ảnh thu nhỏ dùng chung cho mọi bảng danh sách.
 *
 *  Ba việc mà mỗi trang trước đây tự lo theo một kiểu khác nhau:
 *
 *  · Ảnh hỏng thì hiện ô giữ chỗ có biểu tượng, KHÔNG để lại khung vỡ. Ảnh trên
 *    Cloudinary có thể bị dọn hoặc video chưa xử lý xong; để mặc thì bảng lỗ chỗ
 *    những biểu tượng ảnh hỏng của trình duyệt.
 *  · Ô giữ chỗ chiếm ĐÚNG kích thước của ảnh thật, nên chiều cao dòng không nhảy
 *    khi ảnh tải xong.
 *  · Bấm vào phóng to — nhưng chỉ khi có ảnh thật.
 */
interface ThumbProps {
    src?: string | null;
    alt?: string;
    /** Biểu tượng khi không có ảnh. Dùng tên lớp của PrimeIcons. */
    icon?: string;
    size?: number;
    /** Cho phép bấm để xem ảnh lớn. */
    preview?: boolean;
}

export default function Thumb({ src, alt = '', icon = 'pi pi-image', size = 54, preview = true }: ThumbProps) {
    const [failed, setFailed] = useState(false);

    if (!src || failed) {
        return (
            <div
                className="surface-200 border-round flex align-items-center justify-content-center"
                style={{ width: size, height: size, flex: 'none' }}
                aria-label={alt || undefined}
            >
                <i className={`${icon} text-500`} />
            </div>
        );
    }

    return (
        <Image
            src={src}
            alt={alt}
            preview={preview}
            imageStyle={{ width: size, height: size, objectFit: 'cover', borderRadius: 'var(--radius-sm, 6px)' }}
            // onError của <Image> PrimeReact chuyển tiếp xuống thẻ <img> bên trong.
            onError={() => setFailed(true)}
        />
    );
}
