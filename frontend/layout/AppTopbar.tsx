/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { classNames } from 'primereact/utils';
import React, { forwardRef, useContext, useImperativeHandle, useRef, useState } from 'react';
import { AppTopbarRef } from '@/types';
import { LayoutContext } from './context/layoutcontext';
import { useTranslation } from 'react-i18next';
import ChangeLangMenu from './components/ChangeLangMenu';
import UserMenu from './components/UserMenu';
import { BlockUI } from 'primereact/blockui';
import { ProgressSpinner } from 'primereact/progressspinner';

const AppTopbar = forwardRef<AppTopbarRef>((props, ref) => {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const toggleMenu = () => {
        setIsOpen(!isOpen);
    };

    const { layoutConfig, layoutState, setLayoutState, onMenuToggle, showProfileSidebar } = useContext(LayoutContext);
    const menubuttonRef = useRef(null);
    const topbarmenuRef = useRef(null);
    const topbarmenubuttonRef = useRef(null);

    useImperativeHandle(ref, () => ({
        menubutton: menubuttonRef.current,
        topbarmenu: topbarmenuRef.current,
        topbarmenubutton: topbarmenubuttonRef.current
    }));

    const user = JSON.parse(localStorage.getItem('user') ?? '{}');
    // Hiện đúng vai trò thật (11/12/2026) — trước đây mọi tài khoản đều ghi "Technician".
    const userRole = (user as any)?.grantAll ? t('Administrator') : t('Viewer');
    const userName = user?.detail_user?.name || '';
    const displayName = userName ? `${userName} (${userRole})` : userRole;

    return (
        <>
            <BlockUI blocked={isLoggingOut} fullScreen template={<ProgressSpinner strokeWidth="4" style={{ width: '50px', height: '50px' }} />} />
            <div className="layout-topbar">
                <Link href="/" className="layout-topbar-logo">
                    <img src={`/layout/images/logo_ITI.png`} width="auto" height={'35px'} alt="logo" />
                    <img src={`/layout/images/image-removebg-preview.png`} width="auto" height={'35px'} alt="logo" />
                    <span>{t('Smart Camera System')}</span>
                </Link>

                <button ref={menubuttonRef} type="button" className="p-link layout-menu-button layout-topbar-button" onClick={onMenuToggle}>
                    <i className="pi pi-bars" />
                </button>

                <button ref={topbarmenubuttonRef} type="button" className="p-link layout-topbar-menu-button layout-topbar-button" onClick={showProfileSidebar}>
                    <i className="pi pi-ellipsis-v" />
                </button>

                <div ref={topbarmenuRef} className={classNames('layout-topbar-menu', { 'layout-topbar-menu-mobile-active': layoutState.profileSidebarVisible })}>
                    <ChangeLangMenu buttonClassName="p-link layout-topbar-button" />
                    <button type="button" className="p-link layout-topbar-button" title={t('Display settings')} onClick={() => setLayoutState((prev: any) => ({ ...prev, configSidebarVisible: true, profileSidebarVisible: false }))}>
                        <i className="pi pi-palette"></i>
                        <span>{t('Display settings')}</span>
                    </button>
                    {/* <button type="button" className="p-link layout-topbar-button">
                        <i className="pi pi-calendar"></i>
                        <span>{t('Calendar')}</span>
                    </button> */}
                    <span className="p-link layout-topbar-button username" onClick={toggleMenu}>
                        <i className="pi pi-user"></i>
                        {/* <span>{displayName}</span> */}
                        {isOpen && <UserMenu setIsLoggingOut={setIsLoggingOut} />}
                        {displayName}
                    </span>
                    {/* <Link href="/setting">
                    <button type="button" className="p-link layout-topbar-button">
                        <i className="pi pi-cog"></i>
                        <span>Settings</span>
                    </button>
                </Link> */}
                </div>
            </div>
            <style jsx>{`
                .username {
                    white-space: nowrap !important;
                    width: 100%;
                    justify-content: space-between;
                    gap: 0.5rem;
                    display: flex;
                    align-items: center;
                }
                @media (max-width: 990.5px) {
                    .username {
                        gap: 0 !important;
                    }
                }
            `}</style>
        </>
    );
});

AppTopbar.displayName = 'AppTopbar';

export default AppTopbar;
