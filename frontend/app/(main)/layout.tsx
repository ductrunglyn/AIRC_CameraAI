// frontend/app/(main)/layout.tsx
// This file is used to set up the main layout for the application, including metadata and layout
import { Metadata } from 'next';
import React, { Suspense } from 'react';
import Layout from '../../layout/layout';
import ChartThemeSync from '@/layout/context/ChartThemeSync';

interface AppLayoutProps {
    children: React.ReactNode;
}

export const metadata: Metadata = {
    title: 'Smart Camera',
    description: 'GMED cooperated with AIRC to develop this application. The ultimate collection of design-agnostic, flexible and accessible React UI Components.',
    robots: { index: false, follow: false },
    openGraph: {
        type: 'website',
        title: 'Base on PrimeReact SAKAI-REACT',
        url: '#',
        description: '#',
        images: ['https://www.primefaces.org/static/social/sakai-react.png'],
        ttl: 604800
    },
    icons: {
        icon: '/favicon.ico'
    }
};

export const viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 1
};

export default function AppLayout({ children }: AppLayoutProps) {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            {/* Chỉ khu quản trị mới có biểu đồ, nên cầu nối chủ đề cho Chart.js đặt
                ở đây chứ không ở bố cục gốc — trang giới thiệu và trang đăng nhập
                khỏi phải tải theo ~200KB chart.js. Nó đọc LayoutContext khai ở gốc.
                Đứng TRƯỚC <Layout> để effect chạy xong trước khi biểu đồ đầu tiên
                được dựng — React chạy effect theo thứ tự cây. */}
            <ChartThemeSync />
            <Layout>{children}</Layout>
        </Suspense>
    );
}
