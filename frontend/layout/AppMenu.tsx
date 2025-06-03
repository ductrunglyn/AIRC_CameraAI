/* eslint-disable @next/next/no-img-element */

import React, { useContext } from 'react';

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

    const { layoutConfig } = useContext(LayoutContext);

    // Hàm kiểm tra quyền
    const hasPermission = (permissions: Permissions[]) => {
        return user && (user.grantAll || permissions.every((permission) => user.permissions.includes(permission)));
    };

    // Xây dựng danh sách menu
    const model: AppMenuItem[] = [
        {
            label: 'HOME',
            items: [
                { label: 'Dashboard', icon: 'pi pi-fw pi-home', to: '/' },
                { label: 'Watch Stream', icon: 'pi pi-fw pi-video', to: '/stream' },
                // { label: 'Add New Personnel', icon: 'pi pi-fw pi-id-card', to: '/add_person' },
                { label: 'Personnel Management', icon: 'pi pi-w pi-users', to: '/person_managements' },
                // { label: 'Devices Management', icon: 'pi pi-fw pi-camera', to: '/device_managements/list_device' },
                { label: 'Cameras Management', icon: 'pi pi-fw pi-camera', to: '/camera' },
                { label: 'Danh sách video', icon: 'pi pi-fw pi-play', to: '/video_lastest' },
                { label: 'Behavior List', icon: 'pi pi-fw pi-eye', to: '/behavior' },
                { label: 'Severity Levels', icon: 'pi pi-fw pi-exclamation-triangle', to: '/severity' },
                { label: 'Location List', icon: 'pi pi-fw pi-map-marker', to: '/location' },
                { label: 'Position List', icon: 'pi pi-fw pi-id-card', to: '/position' },

                // ...[
                //     { label: 'Truy vấn và thống kê lịch sử', icon: 'pi pi-fw pi-file', to: '/query_history' },
                //     { label: 'Quản lý người dùng', icon: 'pi pi-fw pi-user', to: '/users', requiredPermissions: [Permissions.LIST_ALL_USERS] },
                //     { label: 'Quản lý vai trò & quyền', icon: 'pi pi-fw pi-circle', to: '/role-permissions', requiredPermissions: [Permissions.LIST_ALL_ROLES, Permissions.LIST_ALL_PERMISSIONS] }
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
