'use client';
import React, { useState, createContext, useEffect } from 'react';
import { LayoutState, ChildContainerProps, LayoutConfig, LayoutContextProps } from '@/types';
export const LayoutContext = createContext({} as LayoutContextProps);

/** Khoá lưu lựa chọn giao diện. Phải TRÙNG với khoá trong đoạn script chặn nhấp
 *  nháy ở app/layout.tsx — đổi một chỗ mà quên chỗ kia thì mỗi lần tải trang sẽ
 *  loé lên chủ đề mặc định rồi mới nhảy sang chủ đề đã chọn. */
//  Hậu tố .v3: đổi mặc định sẽ KHÔNG đến được với ai đã mở trang một lần, vì giá
//  trị cũ còn nằm trong localStorage. Mà giá trị đó không phải người dùng chọn —
//  nó chỉ là mặc định cũ được ghi lại. Đổi khoá cho mọi người nhận mặc định mới
//  một lần, rồi từ đó lựa chọn thật của họ mới được giữ.
//
//  .v2 -> .v3 ngày 17/9/2026, khi mặc định chuyển từ nền tối sang nền sáng.
//  .v3 -> .v4 ngày 2/10/2026, khi mặc định đổi sang lara-light-purple.
export const THEME_KEY = 'smartcamera.theme.v4';

/** Nền sáng, màu nhấn tím (lara-light-purple, bộ sáng số 3 của PrimeOne Design —
 *  người dùng chọn 2/10/2026). Từ 17/9 tới 2/10 là teal.
 *
 *  Đổi từ nền tối sang nền sáng ngày 17/9/2026 theo yêu cầu: màn hình phần lớn
 *  thời gian dùng để đọc bảng biểu và báo cáo, và được xem dưới ánh sáng phòng
 *  chứ không phải phòng trực tối. Bộ `lara-light-*` cho nền trắng ngà với chữ
 *  gần đen, không chói như trắng tinh mà cũng không xám xịt.
 *
 *  Đổi màu nhấn phải đổi CẢ bộ chủ đề lẫn thang --brand-*. Hai lý do:
 *
 *  · Bộ chủ đề GHI CỨNG mã màu nhấn vào 82 chỗ trong theme.css chứ không đọc
 *    biến --primary-color, nên không thể đổi màu nhấn bằng cách khai đè biến;
 *    thử làm vậy chỉ được một nửa (menu đổi màu, nút thì không). Muốn màu nhấn
 *    nào thì phải chọn đúng bộ chủ đề màu đó.
 *  · Thang --brand-* trong styles/layout/_identity.scss đang là tím
 *    (--brand-600 chính là #8b5cf6, đúng màu nhấn của lara-light-purple). Chọn bộ
 *    màu khác là phần giao diện riêng lệch tông với phần của bản mẫu.
 *
 *  Người dùng vẫn đổi được sang bộ tối bằng nút chọn giao diện; đây chỉ là giá
 *  trị mặc định cho người mở lần đầu. */
const DEFAULT_THEME = 'lara-light-purple';

export const LayoutProvider = ({ children }: ChildContainerProps) => {
    const [layoutConfig, setLayoutConfig] = useState<LayoutConfig>({
        ripple: false,
        inputStyle: 'outlined',
        menuMode: 'static',
        colorScheme: DEFAULT_THEME.includes('-dark-') ? 'dark' : 'light',
        theme: DEFAULT_THEME,
        scale: 14
    });

    // Đọc lựa chọn đã lưu SAU khi dựng xong, không phải trong hàm khởi tạo state:
    // máy chủ không có localStorage nên đọc ở đó sẽ khiến HTML dựng sẵn khác với
    // HTML của trình duyệt và React báo lỗi hydrate. Thẻ <link> đã được đoạn
    // script trong <head> chỉnh đúng từ trước khi vẽ, nên ở đây chỉ cần đồng bộ
    // lại state cho khớp.
    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(THEME_KEY);
            if (saved && saved !== layoutConfig.theme) {
                setLayoutConfig((prev) => ({
                    ...prev,
                    theme: saved,
                    colorScheme: saved.includes('-dark-') ? 'dark' : 'light'
                }));
            }
        } catch {
            /* trình duyệt chặn localStorage — dùng mặc định, không sao */
        }
    }, []);

    // Ghi lại mỗi lần đổi. Trước đây không lưu gì cả: chọn chủ đề xong tải lại
    // trang là mất, nên nút đổi giao diện gần như vô dụng.
    useEffect(() => {
        try {
            window.localStorage.setItem(THEME_KEY, layoutConfig.theme);
        } catch {
            /* bỏ qua */
        }
    }, [layoutConfig.theme]);

    const [layoutState, setLayoutState] = useState<LayoutState>({
        staticMenuDesktopInactive: false,
        overlayMenuActive: false,
        profileSidebarVisible: false,
        configSidebarVisible: false,
        staticMenuMobileActive: false,
        menuHoverActive: false
    });

    const onMenuToggle = () => {
        if (isOverlay()) {
            setLayoutState((prevLayoutState) => ({ ...prevLayoutState, overlayMenuActive: !prevLayoutState.overlayMenuActive }));
        }

        if (isDesktop()) {
            setLayoutState((prevLayoutState) => ({ ...prevLayoutState, staticMenuDesktopInactive: !prevLayoutState.staticMenuDesktopInactive }));
        } else {
            setLayoutState((prevLayoutState) => ({ ...prevLayoutState, staticMenuMobileActive: !prevLayoutState.staticMenuMobileActive }));
        }
    };

    const showProfileSidebar = () => {
        setLayoutState((prevLayoutState) => ({ ...prevLayoutState, profileSidebarVisible: !prevLayoutState.profileSidebarVisible }));
    };

    const isOverlay = () => {
        return layoutConfig.menuMode === 'overlay';
    };

    const isDesktop = () => {
        return window.innerWidth > 991;
    };

    const value: LayoutContextProps = {
        layoutConfig,
        setLayoutConfig,
        layoutState,
        setLayoutState,
        onMenuToggle,
        showProfileSidebar
    };

    return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
};
