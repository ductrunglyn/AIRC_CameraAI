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

const AppMenu = () => {
    // Lấy danh sách quyền của người dùng
    const { user } = useUserContext();
    const { t } = useTranslation();
    const { layoutConfig } = useContext(LayoutContext);

    // Hàm kiểm tra quyền
    const hasPermission = (permissions: Permissions[]) => {
        return user && (user.grantAll || permissions.every((permission) => user.permissions.includes(permission)));
    };

    // Xây dựng danh sách menu
    const model: AppMenuItem[] = [
        {
            label: `${t('HOME')}`,
            items: [
                { label: `${t('Dashboard')}`, icon: 'pi pi-fw pi-home', to: '/' },
                { label: `${t('Watch Stream')}`, icon: 'pi pi-fw pi-video', to: '/stream' },
                // { label: `${t('Add New Personnel')}`, icon: 'pi pi-fw pi-id-card', to: '/add_person' },
                { label: `${t('Personnel Management')}`, icon: 'pi pi-w pi-users', to: '/person_managements' },
                // { label: `${t('Devices Management')}`, icon: 'pi pi-fw pi-camera', to: '/device_managements/list_device' },
                { label: `${t('Cameras Management')}`, icon: 'pi pi-fw pi-camera', to: '/camera' },
                { label: `${t('Location List')}`, icon: 'pi pi-fw pi-map-marker', to: '/location' },
                { label: `${t('Behavior List')}`, icon: 'pi pi-fw pi-eye', to: '/behavior' },
                { label: `${t('Severity Levels')}`, icon: 'pi pi-fw pi-exclamation-triangle', to: '/severity' },
                { label: `${t('Abnormal Settings')}`, icon: 'pi pi-fw pi-sliders-h', to: '/abnormal_settings' },
                { label: `${t('Position List')}`, icon: 'pi pi-fw pi-id-card', to: '/position' },
                { label: `${t('Video List')}`, icon: 'pi pi-fw pi-play', to: '/video_lastest' },
                // { label: `${t('Person Appearances')}`, icon: 'pi pi-fw pi-spin pi-spinner', to: '/person_appearances' },
                // { label: `${t('Users Management')}`, icon: 'pi pi-fw pi-user', to: '/users' },
                { label: `${t('Image Upload')}`, icon: 'pi pi-fw pi-file-import', to: '/image_upload' },

                // ...[
                //     { label: `${t('Truy vấn và thống kê lịch sử')}`, icon: 'pi pi-fw pi-file', to: '/query_history' },
                //     { label: `${t('Quản lý người dùng')}`, icon: 'pi pi-fw pi-user', to: '/users', requiredPermissions: [Permissions.LIST_ALL_USERS] },
                //     { label: `${t('Quản lý vai trò & quyền')}`, icon: 'pi pi-fw pi-circle', to: '/role-permissions', requiredPermissions: [Permissions.LIST_ALL_ROLES, Permissions.LIST_ALL_PERMISSIONS] }
                // ].filter((item) => !item.requiredPermissions || hasPermission(item.requiredPermissions))
            ]
        }
    ];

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
