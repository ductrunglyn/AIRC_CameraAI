/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { classNames } from 'primereact/utils';
import React, { forwardRef, useContext, useImperativeHandle, useRef, useState } from 'react';
import { AppTopbarRef } from '@/types';
import { LayoutContext } from './context/layoutcontext';
import UserMenu from './components/UserMenu';
import { useTranslation } from 'react-i18next';
import { Menu } from 'primereact/menu';

const AppTopbar = forwardRef<AppTopbarRef>((props, ref) => {
    const { t, i18n } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);

    const langMenu = useRef<any>(null);

    const languageOptions = [
        {
            label: 'English',
            icon: <img src="layout/images/flags/en.png" alt="en" width="20" className="mr-2" />,
            command: () => i18n.changeLanguage('en')
        },
        {
            label: 'Tiếng Việt',
            icon: <img src="layout/images/flags/vn.png" alt="vi" width="20" className="mr-2" />,
            command: () => i18n.changeLanguage('vi')
        }
    ];

    const handleToggleLanguage = () => {
        const nextLang = i18n.language === 'en' ? 'vi' : 'en';
        i18n.changeLanguage(nextLang);
    };

    const toggleMenu = () => {
        setIsOpen(!isOpen);
    };

    const { layoutConfig, layoutState, onMenuToggle, showProfileSidebar } = useContext(LayoutContext);
    const menubuttonRef = useRef(null);
    const topbarmenuRef = useRef(null);
    const topbarmenubuttonRef = useRef(null);

    useImperativeHandle(ref, () => ({
        menubutton: menubuttonRef.current,
        topbarmenu: topbarmenuRef.current,
        topbarmenubutton: topbarmenubuttonRef.current
    }));

    return (
        <div className="layout-topbar">
            <Link href="/" className="layout-topbar-logo">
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
                <Menu model={languageOptions} popup ref={langMenu} />
                <button type="button" className="p-link layout-topbar-button" onClick={(e) => langMenu.current.toggle(e)}>
                    <i className="pi pi-globe"></i>
                    <span>{i18n.language === 'en' ? 'English' : 'Tiếng Việt'}</span>
                </button>
                <button type="button" className="p-link layout-topbar-button">
                    <i className="pi pi-calendar"></i>
                    <span>{t('Calendar')}</span>
                </button>
                <button type="button" className="p-link layout-topbar-button" onClick={toggleMenu}>
                    <i className="pi pi-user"></i>
                    <span>{t('Profile')}</span>
                    {isOpen && <UserMenu />}
                </button>
                {/* <Link href="/setting">
                    <button type="button" className="p-link layout-topbar-button">
                        <i className="pi pi-cog"></i>
                        <span>Settings</span>
                    </button>
                </Link> */}
            </div>
        </div>
    );
});

AppTopbar.displayName = 'AppTopbar';

export default AppTopbar;
