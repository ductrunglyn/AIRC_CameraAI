/* eslint-disable @next/next/no-img-element */

import React, { useContext } from 'react';
import { useTranslation } from 'react-i18next';

// Context
import { LayoutContext } from './context/layoutcontext';
import { MenuProvider } from './context/menucontext';
import { useUserContext } from './context/usercontext';

// Components
import AppMenuitem from './AppMenuitem';

// Types and Enums
import { AppMenuItem } from '@/types';
import { Permissions } from '@/enums/permissions.enums';
import { useQuyen } from './hooks/useQuyen';

const AppMenu = () => {
    // Lấy danh sách quyền của người dùng
    const { user } = useUserContext();
    const { t } = useTranslation();
    const { layoutConfig } = useContext(LayoutContext);
    const { duocVaoTrang } = useQuyen();

    // Hàm kiểm tra quyền
    const hasPermission = (permissions: Permissions[]) => {
        return user && (user.grantAll || permissions.every((permission) => user.permissions.includes(permission)));
    };

    /** Bốn nhóm theo VIỆC người dùng đang làm, không theo bảng trong CSDL.
     *
     *  Trước đây cả 11 mục nằm chung một nhóm tên "HOME" — từ xem camera trực
     *  tiếp tới khai báo mức độ nghiêm trọng đều xếp cạnh nhau, nên muốn tìm gì
     *  cũng phải đọc hết danh sách. Ba loại việc này khác hẳn nhau về tần suất:
     *  Giám sát là việc hằng ngày, Danh mục là khai báo một lần rồi thôi.
     *
     *  Thứ tự nhóm đi theo tần suất dùng, không theo bảng chữ cái. */
    const model: AppMenuItem[] = [
        {
            label: `${t('Monitoring')}`,
            items: [
                { label: `${t('Dashboard')}`, icon: 'pi pi-fw pi-home', to: '/' },
                { label: `${t('Watch Stream')}`, icon: 'pi pi-fw pi-video', to: '/stream' },
                { label: `${t('Video List')}`, icon: 'pi pi-fw pi-play', to: '/video_lastest' },
                { label: `${t('Person Appearances')}`, icon: 'pi pi-fw pi-history', to: '/person_appearances' },
                { label: `${t('Email Reports')}`, icon: 'pi pi-fw pi-envelope', to: '/daily_report', requiredPermissions: [Permissions.SEND_DAILY_REPORT] }
            ].filter((item) => !item.requiredPermissions || hasPermission(item.requiredPermissions))
        },
        {
            label: `${t('People section')}`,
            items: [
                { label: `${t('Personnel Management')}`, icon: 'pi pi-fw pi-users', to: '/person_managements' },
                { label: `${t('Face Training')}`, icon: 'pi pi-fw pi-id-card', to: '/face_training' },
                // Đặt trong nhóm Nhân sự chứ không phải Hệ thống: việc người dùng
                // làm ở đây là bổ sung thông tin cho người mới, cùng loại việc với
                // hai mục trên, chứ không phải chỉnh cấu hình máy móc.
                { label: `${t('Auto Enrollment')}`, icon: 'pi pi-fw pi-bolt', to: '/automation' },
                { label: `${t('Position List')}`, icon: 'pi pi-fw pi-briefcase', to: '/position' }
            ]
        },
        {
            label: `${t('Configuration')}`,
            items: [
                { label: `${t('Cameras Management')}`, icon: 'pi pi-fw pi-camera', to: '/camera' },
                { label: `${t('Location List')}`, icon: 'pi pi-fw pi-map-marker', to: '/location' },
                { label: `${t('Behavior List')}`, icon: 'pi pi-fw pi-eye', to: '/behavior' },
                { label: `${t('Severity Levels')}`, icon: 'pi pi-fw pi-exclamation-triangle', to: '/severity' },
                { label: `${t('Abnormal Settings')}`, icon: 'pi pi-fw pi-sliders-h', to: '/abnormal_settings' }
            ]
        },
        {
            // Hai trang này vốn đã tồn tại nhưng bị gỡ khỏi menu nên không có
            // đường nào bấm vào. Đưa lại, kèm lọc theo quyền — hiện `grantAll`
            // của Admin cho qua hết; khi bật phân quyền thật thì bộ lọc này đã
            // sẵn sàng, không phải sửa lại.
            label: `${t('System')}`,
            items: [
                { label: `${t('Users Management')}`, icon: 'pi pi-fw pi-user', to: '/users', requiredPermissions: [Permissions.LIST_ALL_USERS] },
                { label: `${t('Roles & Permissions')}`, icon: 'pi pi-fw pi-shield', to: '/role-permissions', requiredPermissions: [Permissions.LIST_ALL_ROLES, Permissions.LIST_ALL_PERMISSIONS] }
            ].filter((item) => !item.requiredPermissions || hasPermission(item.requiredPermissions))
        }
    ]
        // Người xem chỉ thấy những trang được phép (layout/hooks/useQuyen.ts);
        // nhóm nào hết mục thì bỏ luôn tên nhóm.
        .map((group) => ({ ...group, items: (group.items as AppMenuItem[]).filter((item) => !item.to || duocVaoTrang(item.to)) }))
        .filter((group) => group.items && group.items.length > 0);

    return (
        <MenuProvider>
            <ul className="layout-menu">
                {model.map((item, i) => {
                    return !item?.seperator ? <AppMenuitem item={item} root={true} index={i} key={item.label} /> : <li className="menu-separator"></li>;
                })}
            </ul>
        </MenuProvider>
    );
};

export default AppMenu;
