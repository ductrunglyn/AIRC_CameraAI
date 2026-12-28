/* eslint-disable @next/next/no-img-element */
'use client';

/** Khung chung cho các trang trạng thái: 404, không đủ quyền, lỗi hệ thống.
 *
 *  Trước đây mỗi trang là một bản sao của mẫu Sakai: logo Sakai, ảnh minh hoạ
 *  trong /public/demo, chữ Lorem ipsum, và ba liên kết "Câu hỏi thường gặp" /
 *  "Trung tâm giải pháp" đều trỏ về trang chủ. Người dùng gặp lỗi mà thấy thương
 *  hiệu của sản phẩm khác thì tưởng bấm nhầm sang đâu.
 *
 *  Toàn bộ màu ở đây lấy từ biến chủ đề, nên đúng ở cả chế độ sáng lẫn tối.
 */

import React from 'react';
import { Button } from 'primereact/button';
import { useRouter } from 'next/navigation';

interface StatusPageProps {
    /** Mã hiển thị nhỏ phía trên tiêu đề, ví dụ "404". Bỏ trống thì ẩn. */
    code?: string;
    icon: string;
    /** Sắc thái quyết định màu vòng tròn biểu tượng. */
    tone: 'danger' | 'warning' | 'info';
    title: string;
    message: string;
    actionLabel: string;
    actionHref: string;
}

const TONE_COLOR: Record<StatusPageProps['tone'], string> = {
    danger: 'var(--red-500)',
    warning: 'var(--orange-500)',
    info: 'var(--primary-color)'
};

export default function StatusPage({ code, icon, tone, title, message, actionLabel, actionHref }: StatusPageProps) {
    const router = useRouter();
    const color = TONE_COLOR[tone];

    return (
        <div className="surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden px-4">
            <div className="flex flex-column align-items-center justify-content-center w-full" style={{ maxWidth: '30rem' }}>
                <img src="/layout/images/logo_AIRC.png" alt="Smart Camera" className="mb-4 flex-shrink-0" style={{ width: '4rem', height: '4rem', borderRadius: '50%' }} />

                <div className="w-full surface-card border-round-xl p-5 text-center" style={{ border: '1px solid var(--surface-border)', boxShadow: '0 1px 2px rgba(0,0,0,.04), 0 12px 32px -16px rgba(0,0,0,.35)' }}>
                    <div
                        className="flex justify-content-center align-items-center border-circle mx-auto mb-4"
                        style={{
                            height: '3.5rem',
                            width: '3.5rem',
                            // Nền nhạt cùng tông thay vì màu đặc: vòng tròn màu đặc ở
                            // giữa khối làm mắt dừng lại ở biểu tượng thay vì ở chữ.
                            background: `color-mix(in srgb, ${color} 16%, transparent)`,
                            color
                        }}
                    >
                        <i className={`pi ${icon} text-3xl`} />
                    </div>

                    {code && (
                        <div className="font-bold mb-2" style={{ color, letterSpacing: '0.08em' }}>
                            {code}
                        </div>
                    )}

                    <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-color)' }}>
                        {title}
                    </h1>
                    <p className="mb-5 line-height-3" style={{ color: 'var(--text-color-secondary)' }}>
                        {message}
                    </p>

                    <Button icon="pi pi-arrow-left" label={actionLabel} onClick={() => router.push(actionHref)} />
                </div>
            </div>
        </div>
    );
}
