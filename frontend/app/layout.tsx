'use client';
import React, { useEffect } from 'react';
import 'primeflex/primeflex.css';
import 'primeicons/primeicons.css';
import '../styles/layout/layout.scss';
import '../modules/base/styles/Base.scss';
import { PrimeReactProvider } from 'primereact/api';
import UserProvider from '@/layout/context/usercontext';
import { LayoutProvider } from '@/layout/context/layoutcontext';
import '../i18n/i18n.tsx';
import { useTranslation } from 'react-i18next';
interface RootLayoutProps {
    children: React.ReactNode;
}

// RootLayout
export default function RootLayout({ children }: RootLayoutProps) {
    const { i18n } = useTranslation();
    useEffect(() => {
        const savedLanguage = localStorage.getItem('appLanguage');
        if (savedLanguage) {
            i18n.changeLanguage(savedLanguage);
        }
    }, []);

    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <link id="theme-css" href={`/themes/lara-light-indigo/theme.css`} rel="stylesheet" />
            </head>
            <body>
                <PrimeReactProvider>
                    <UserProvider>
                        <LayoutProvider>{children}</LayoutProvider>
                    </UserProvider>
                </PrimeReactProvider>
            </body>
        </html>
    );
}
