/* eslint-disable react-hooks/exhaustive-deps */
'use client';

import React, { useContext, useEffect, useRef } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';

import { classNames } from 'primereact/utils';
import { useEventListener, useMountEffect, useUnmountEffect } from 'primereact/hooks';
import { PrimeReactContext } from 'primereact/api';

import AppFooter from './AppFooter';
import AppSidebar from './AppSidebar';
import AppTopbar from './AppTopbar';
import AppConfig from './AppConfig';

import { LayoutContext } from './context/layoutcontext';
import { ChildContainerProps, LayoutState, AppTopbarRef } from '@/types';

import ClientOnly from './components/ClientOnly';
import { useQuyen } from './hooks/useQuyen';
import { useUserContext } from './context/usercontext';
import { Button } from 'primereact/button';
import { useTranslation } from 'react-i18next';

const Layout = ({ children }: ChildContainerProps) => {
    const { layoutConfig, layoutState, setLayoutState } = useContext(LayoutContext);
    const { setRipple } = useContext(PrimeReactContext);
    const topbarRef = useRef<AppTopbarRef>(null);
    const sidebarRef = useRef<HTMLDivElement>(null);
    const [bindMenuOutsideClickListener, unbindMenuOutsideClickListener] = useEventListener({
        type: 'click',
        listener: (event) => {
            const isOutsideClicked = !(
                sidebarRef.current?.isSameNode(event.target as Node) ||
                sidebarRef.current?.contains(event.target as Node) ||
                topbarRef.current?.menubutton?.isSameNode(event.target as Node) ||
                topbarRef.current?.menubutton?.contains(event.target as Node)
            );

            if (isOutsideClicked) {
                hideMenu();
            }
        }
    });

    const pathname = usePathname();
    const searchParams = useSearchParams();
    useEffect(() => {
        hideMenu();
        hideProfileMenu();
    }, [pathname, searchParams]);

    const [bindProfileMenuOutsideClickListener, unbindProfileMenuOutsideClickListener] = useEventListener({
        type: 'click',
        listener: (event) => {
            const isOutsideClicked = !(
                topbarRef.current?.topbarmenu?.isSameNode(event.target as Node) ||
                topbarRef.current?.topbarmenu?.contains(event.target as Node) ||
                topbarRef.current?.topbarmenubutton?.isSameNode(event.target as Node) ||
                topbarRef.current?.topbarmenubutton?.contains(event.target as Node)
            );

            if (isOutsideClicked) {
                hideProfileMenu();
            }
        }
    });

    const hideMenu = () => {
        setLayoutState((prevLayoutState: LayoutState) => ({
            ...prevLayoutState,
            overlayMenuActive: false,
            staticMenuMobileActive: false,
            menuHoverActive: false
        }));
        unbindMenuOutsideClickListener();
        unblockBodyScroll();
    };

    const hideProfileMenu = () => {
        setLayoutState((prevLayoutState: LayoutState) => ({
            ...prevLayoutState,
            profileSidebarVisible: false
        }));
        unbindProfileMenuOutsideClickListener();
    };

    const blockBodyScroll = (): void => {
        if (document.body.classList) {
            document.body.classList.add('blocked-scroll');
        } else {
            document.body.className += ' blocked-scroll';
        }
    };

    const unblockBodyScroll = (): void => {
        if (document.body.classList) {
            document.body.classList.remove('blocked-scroll');
        } else {
            document.body.className = document.body.className.replace(new RegExp('(^|\\b)' + 'blocked-scroll'.split(' ').join('|') + '(\\b|$)', 'gi'), ' ');
        }
    };

    useEffect(() => {
        if (layoutState.overlayMenuActive || layoutState.staticMenuMobileActive) {
            bindMenuOutsideClickListener();
        }

        layoutState.staticMenuMobileActive && blockBodyScroll();
    }, [layoutState.overlayMenuActive, layoutState.staticMenuMobileActive]);

    useEffect(() => {
        if (layoutState.profileSidebarVisible) {
            bindProfileMenuOutsideClickListener();
        }
    }, [layoutState.profileSidebarVisible]);

    useUnmountEffect(() => {
        unbindMenuOutsideClickListener();
        unbindProfileMenuOutsideClickListener();
    });

    // Chặn trang theo vai trò: Người xem gõ thẳng địa chỉ trang quản trị thì thấy
    // lời báo rõ ràng thay vì một trang mà mọi lệnh gọi API đều bị từ chối.
    const { t } = useTranslation();
    const { duocVaoTrang } = useQuyen();
    const dieuHuong = useRouter();
    const { user, isLoading } = useUserContext();
    const biChan = !isLoading && !!user && !duocVaoTrang(pathname);

    const containerClass = classNames('layout-wrapper', {
        'layout-overlay': layoutConfig.menuMode === 'overlay',
        'layout-static': layoutConfig.menuMode === 'static',
        'layout-static-inactive': layoutState.staticMenuDesktopInactive && layoutConfig.menuMode === 'static',
        'layout-overlay-active': layoutState.overlayMenuActive,
        'layout-mobile-active': layoutState.staticMenuMobileActive,
        'p-input-filled': layoutConfig.inputStyle === 'filled',
        'p-ripple-disabled': !layoutConfig.ripple,
        // Lớp bản sắc cần biết đang là nền sáng hay tối để chọn sắc đậm/nhạt cho
        // màu nhấn — cùng một màu không đủ tương phản trên cả hai nền. Chỗ này
        // là phương án dự phòng cho trình duyệt chưa hỗ trợ :has() (xem
        // styles/layout/_identity.scss).
        'layout-light': layoutConfig.colorScheme !== 'dark',
        'layout-dark': layoutConfig.colorScheme === 'dark'
    });

    return (
        <ClientOnly>
            <React.Fragment>
                <div className={containerClass}>
                    <AppTopbar ref={topbarRef} />
                    <div ref={sidebarRef} className="layout-sidebar">
                        <AppSidebar />
                    </div>
                    <div className="layout-main-container">
                        {/* key theo đường dẫn: đổi trang thì khối này dựng lại và
                            chạy hiệu ứng vào trang (.page-enter, _identity.scss) —
                            một nhịp mờ-hiện ngắn cho biết nội dung đã đổi. Đổi tham
                            số ?group= trên cùng trang thì KHÔNG chạy lại. */}
                        <div className="layout-main">
                            <div key={pathname} className="page-enter">
                                {biChan ? (
                                    <div className="khong-quyen" role="alert">
                                        <i className="pi pi-lock" aria-hidden="true" />
                                        <h1 className="display-title">{t('This page is for administrators')}</h1>
                                        <p>{t('Your account can view the dashboard, cameras, videos and appearances. Ask an administrator if you need more access.')}</p>
                                        <Button label={t('Back to dashboard')} icon="pi pi-home" onClick={() => dieuHuong.push('/')} />
                                    </div>
                                ) : (
                                    children
                                )}
                            </div>
                        </div>
                        <AppFooter />
                    </div>
                    <AppConfig />
                    <div className="layout-mask"></div>
                </div>
            </React.Fragment>
        </ClientOnly>
    );
};

export default Layout;
