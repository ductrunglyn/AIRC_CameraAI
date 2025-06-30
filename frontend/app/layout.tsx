//frontend/app/layout.tsx
// This file is used to set up the root layout for the application, including global styles,
'use client';
import React, { useState } from 'react';
import 'primeflex/primeflex.css';
import 'primeicons/primeicons.css';
import '../styles/layout/layout.scss';
import '../modules/base/styles/Base.scss';
import { PrimeReactProvider } from 'primereact/api';
import UserProvider from '@/layout/context/usercontext';
import { LayoutProvider } from '@/layout/context/layoutcontext';
import '../i18n/i18n.tsx';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

interface RootLayoutProps {
    children: React.ReactNode;
}

// RootLayout
export default function RootLayout({ children }: RootLayoutProps) {
    const [queryClient] = useState(() => new QueryClient());

    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <link id="theme-css" href={`/themes/lara-light-indigo/theme.css`} rel="stylesheet" />
            </head>
            <body>
                <QueryClientProvider client={queryClient}>
                    <PrimeReactProvider>
                        <UserProvider>
                            <LayoutProvider>{children}</LayoutProvider>
                        </UserProvider>
                    </PrimeReactProvider>
                    <ReactQueryDevtools initialIsOpen={false} />
                </QueryClientProvider>
            </body>
        </html>
    );
}
