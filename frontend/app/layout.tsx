//frontend/app/layout.tsx
// This file is used to set up the root layout for the application, including global styles,
'use client';
import React, { useState } from 'react';
import 'primeflex/primeflex.css';
import 'primeicons/primeicons.css';
// KHÔNG import 'primereact/resources/primereact.min.css'. Từ PrimeReact 10 tệp
// đó là tệp RỖNG có chủ đích ("has been deprecated... included in the build as an
// empty file" — 153 byte, chỉ có mỗi dòng chú thích đó). Toàn bộ CSS của
// component đã dồn vào tệp chủ đề, tức là <link id="theme-css"> bên dưới. Import
// thêm chỉ gây hiểu lầm rằng bỏ nó đi sẽ mất kiểu dáng.
import '../styles/layout/layout.scss';
import { PrimeReactProvider } from 'primereact/api';
import UserProvider from '@/layout/context/usercontext';
import { LayoutProvider } from '@/layout/context/layoutcontext';
import '../i18n/i18n.tsx';
import { fontTieuDe } from './fonts';
import { ganXacThucToanCuc } from '@/modules/admin/api/phien';

// Gắn token cho mọi lệnh gọi API (axios mặc định + fetch) ngay khi mã chạy trên
// trình duyệt — TRƯỚC khi trang nào kịp gọi API. Xem modules/admin/api/phien.ts.
ganXacThucToanCuc();

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

interface RootLayoutProps {
    children: React.ReactNode;
}

// RootLayout
export default function RootLayout({ children }: RootLayoutProps) {
    const [queryClient] = useState(() => new QueryClient());

    return (
        <html lang="en" suppressHydrationWarning className={fontTieuDe.variable}>
            <head>
                <link id="theme-css" href={`/themes/lara-light-purple/theme.css`} rel="stylesheet" />
                {/* Áp chủ đề đã lưu TRƯỚC khi trình duyệt vẽ khung hình đầu tiên.
                    Nếu để React sửa href trong useEffect thì người dùng sẽ thấy
                    loé chủ đề mặc định rồi mới nhảy sang chủ đề của mình — với
                    cặp sáng/tối thì cú loé đó chói mắt. Khoá và tên bộ mặc định
                    phải TRÙNG với THEME_KEY và DEFAULT_THEME trong
                    layout/context/layoutcontext.tsx. */}
                <script
                    dangerouslySetInnerHTML={{
                        __html: `(function(){try{var t=localStorage.getItem('smartcamera.theme.v4');if(t&&/^[a-z0-9-]+$/.test(t)){var l=document.getElementById('theme-css');if(l)l.href='/themes/'+t+'/theme.css';}}catch(e){}})();`
                    }}
                />
            </head>
            <body>
                <QueryClientProvider client={queryClient}>
                    <PrimeReactProvider>
                        <UserProvider>
                            {/* Cầu nối chủ đề cho MUI và Chart.js nằm ở bố cục của
                                nhóm (main) — xem app/(main)/layout.tsx. Chỉ khu quản
                                trị mới dùng hai thư viện đó; để ở đây thì trang giới
                                thiệu và trang đăng nhập cũng phải tải theo. */}
                            <LayoutProvider>{children}</LayoutProvider>
                        </UserProvider>
                    </PrimeReactProvider>
                    <ReactQueryDevtools initialIsOpen={false} />
                </QueryClientProvider>
            </body>
        </html>
    );
}
