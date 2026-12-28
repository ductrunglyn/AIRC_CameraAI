'use client';

import React, { useEffect, useRef, useState } from 'react';

// Next.js and utilities
import { format, isValid } from 'date-fns';

// PrimeReact components
import { Badge } from 'primereact/badge';
import { BreadCrumb } from 'primereact/breadcrumb';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { InputText } from 'primereact/inputtext';
import { MultiSelect } from 'primereact/multiselect';
import { RadioButton } from 'primereact/radiobutton';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Toolbar } from 'primereact/toolbar';
import { classNames } from 'primereact/utils';
import { FilterMatchMode, FilterOperator } from 'primereact/api';

// Icon imports
import { FiGrid, FiUser, FiUserPlus, FiUsers } from 'react-icons/fi';
import { FaPencilAlt, FaUserLock } from 'react-icons/fa';

// Services and API
import UserService from '../../../modules/admin/service/UserService';
import RoleService from '../../../modules/admin/service/RoleService';
import RBAC from '@/app/api/RBAC';

// Types and enums
import { Base } from '@/types';
import { Permissions } from '@/enums/permissions.enums';

// Custom components
import GenericButton from '@/layout/components/GenericButton';
import ExportButton from '@/layout/components/ExportButton';
import CancelButton from '@/layout/components/CancelButton';
import DeleteButton from '@/layout/components/DeleteButton';
import EditButton from '@/layout/components/EditButton';
import NewButton from '@/layout/components/NewButton';
import SaveButton from '@/layout/components/SaveButton';
import { Paginator } from 'primereact/paginator';
import { useTranslation } from 'react-i18next';

/** Dấu sao cho trường bắt buộc.
 *
 *  Hộp thoại này vốn đã chặn lưu khi thiếu — nhưng chỉ báo SAU khi bấm Lưu. Người
 *  dùng phải điền hết rồi bấm mới biết mình bỏ sót ô nào. Dấu sao nói trước, và
 *  dùng đúng quy ước với biểu mẫu dùng chung ở FormData.tsx.
 *
 *  Danh sách trường bắt buộc theo CreateUserSchema — backend/src/validation/user.validation.ts */
const Req = () => (
    <span className="ml-1" style={{ color: 'var(--red-500)' }} aria-hidden="true">
        *
    </span>
);

const Crud = () => {
    const { t } = useTranslation();
    let emptyUser: Base.User = {
        _id: '',
        username: '',
        password: '',
        roles: [],
        createdBy: null,
        updatedBy: null,
        createdAt: '',
        updatedAt: '',
        status: true,
        detail_user: {
            user_code: '',
            name: '',
            avatar: '',
            birth_date: '',
            address: '',
            gender: ''
        }
    };

    const [users, setUsers] = useState<Base.User[] | null>(null);
    const [userDialog, setUserDialog] = useState(false);
    const [roles, setRoles] = useState<{ label: string; value: { _id: string; name: string } }[]>([]);
    const [deleteUserDialog, setDeleteUserDialog] = useState(false);
    const [deleteUsersDialog, setDeleteUsersDialog] = useState(false);
    const [user, setUser] = useState<Base.User>(emptyUser);
    const [selectedUsers, setSelectedUsers] = useState<Base.User[] | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [globalFilter, setGlobalFilter] = useState<string | null>(null);
    const [totalRecords, setTotalRecords] = useState(0);
    const [rows, setRows] = useState(10);
    const [page, setPage] = useState(1);
    const [filters1, setFilters1] = useState<DataTableFilterMeta>({});
    const toast = useRef<Toast>(null);
    const dt = useRef<DataTable<any>>(null);
    const userService = new UserService();
    const roleService = new RoleService();
    const breadcrumbHome = { icon: 'pi pi-home', to: '/' };
    const breadcrumbItems = [{ label: t('User management') }];
    const [filteredUsers, setFilteredUsers] = useState<Base.User[] | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [selectedUser, setSelectedUser] = useState<Base.User | null>(null);
    const [detailDialog, setDetailDialog] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);

    let permissions = RBAC();
    const fetchUsers = async (page: number, rows: number) => {
        // Trang này tự gọi API chứ không qua EntityPageTemplate, nên phải tự lo
        // trạng thái đang tải. Thiếu nó thì trong lúc chờ mạng bảng hiện rỗng
        // trơn, nhìn y hệt như {t('No users found')} — người xem không phân
        // biệt được đang tải với không có dữ liệu.
        setLoading(true);
        try {
            const response = await userService.getUsers(page, rows);
            setFilteredUsers(response.data);
            setTotalRecords(response.total);
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: t('Error'), detail: t('Failed to fetch users') });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers(page, rows);
    }, [page, rows]);

    const fetchRoles = async () => {
        try {
            const response = await roleService.getRoles(1, 30);
            const roleOptions = response.data
                .filter((role: any) => role.status === true)
                .map((role: any) => ({
                    label: role.name,
                    value: { _id: role._id, name: role.name }
                }));
            setRoles(roleOptions);
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: 'Failed to fetch roles' });
        }
    };

    useEffect(() => {
        fetchRoles();
    }, []);

    const openNew = () => {
        setUser(emptyUser);
        setSubmitted(false);
        setUserDialog(true);
    };
    // Đang test
    // const openEdit = () => {
    //     setUser(emptyUser);
    //     setSubmitted(false);
    //     setUserDialog(true);
    // };

    const hideDialog = () => {
        setSubmitted(false);
        setUserDialog(false);
    };

    const hideDeleteUserDialog = () => {
        setDeleteUserDialog(false);
    };

    const hideDeleteUsersDialog = () => {
        setDeleteUsersDialog(false);
    };

    const updateUser = async () => {
        setSubmitted(true);

        if (user.username.trim()) {
            try {
                const updatedUser = await userService.updateUser(user._id, {
                    password: user.password,
                    roles: user.roles.map((role: Base.Role) => role._id)
                });
                const updatedUsers = users?.map((u) => (u._id === updatedUser._id ? updatedUser : u));
                setUsers(updatedUsers || null);
                setUserDialog(false);
                setUser(emptyUser);
                toast.current?.show({ severity: 'success', summary: 'Successful', detail: 'User Updated', life: 3000 });
            } catch (error) {
                toast.current?.show({ severity: 'error', summary: 'Error', detail: 'Failed to update user' });
            }
        }
    };

    const saveUser = async () => {
        setSubmitted(true);

        // Chặn ngay ở đây khi còn thiếu trường bắt buộc.
        //
        // Trước đây điều kiện duy nhất là `user.username.trim()`. Nghĩa là các ô
        // khác vẫn tô đỏ và vẫn hiện dòng "... là bắt buộc", nhưng yêu cầu VẪN được
        // gửi đi — rồi máy chủ trả lỗi bằng tiếng Anh của thư viện kiểm tra. Người
        // dùng thấy hai thông báo khác nhau cho cùng một lỗi, và cái đỏ ngay dưới ô
        // thì hoá ra chỉ để trang trí.
        //
        // Mật khẩu chỉ bắt buộc khi tạo mới: sửa mà để trống là giữ mật khẩu cũ.
        const d = user.detail_user;
        const missing =
            !user.username?.trim() ||
            (!user._id && !user.password?.trim()) ||
            !user.roles?.length ||
            !d?.name?.trim() ||
            !d?.user_code?.trim() ||
            !d?.birth_date ||
            !d?.address?.trim() ||
            !d?.gender;

        if (missing) {
            toast.current?.show({
                severity: 'warn',
                summary: t('Please fill in all required fields'),
                life: 3000
            });
            return;
        }

        if (user.username.trim()) {
            let _users = [...(users || [])];
            let _user = { ...user };

            if (_user.detail_user && _user.detail_user.birth_date) {
                _user.detail_user.birth_date = format(new Date(_user.detail_user.birth_date), 'yyyy-MM-dd');
            }

            if (user._id) {
                try {
                    const updatedUser = await userService.updateUser(_user._id.toString(), {
                        password: _user.password,
                        roles: _user.roles.map((role: Base.Role) => role._id)
                    });
                    const index = findIndexById(user._id);
                    _users[index] = updatedUser;
                    toast.current?.show({ severity: 'success', summary: 'Successful', detail: 'User Updated', life: 3000 });
                } catch (error) {
                    toast.current?.show({ severity: 'error', summary: 'Error', detail: 'Failed to update user' });
                }
            } else {
                try {
                    const createdUser = await userService.createUser(_user);
                    _users.push(createdUser);
                    toast.current?.show({ severity: 'success', summary: 'Successful', detail: 'User Created', life: 3000 });
                } catch (error) {
                    toast.current?.show({ severity: 'error', summary: 'Error', detail: 'Failed to create user' });
                }
            }

            setUsers(_users);
            setUserDialog(false);
            setUser(emptyUser);
        }
        fetchUsers(page, rows);
    };

    {
        /* const onPage = (event) => {
        setPage(event.page + 1); // Cập nhật state page khi người dùng thay đổi trang
        setRows(event.rows); // Cập nhật state rows khi người dùng thay đổi số lượng hàng mỗi trang
    }; */
    }

    const editUser = (user: Base.User) => {
        const activeRoles = user.roles.filter((role: any) => role.status === true);
        setUser({ ...user, roles: activeRoles });
        setUserDialog(true);
    };

    const confirmDeleteUser = (user: Base.User) => {
        setUser(user);
        setDeleteUserDialog(true);
    };

    const changeUserStatus = async () => {
        try {
            await userService.changeUserStatus(user._id.toString(), false);
            let _users = users?.map((val) => (val._id === user._id ? { ...val, status: false } : val));
            setUsers(_users || null);
            setDeleteUserDialog(false);
            setUser(emptyUser);
            toast.current?.show({ severity: 'success', summary: 'Successful', detail: 'User Deleted', life: 3000 });
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: 'Failed to delete user' });
        }
    };

    const findIndexById = (id: string) => {
        let index = -1;
        if (!users) return -1;
        for (let i = 0; i < users.length; i++) {
            if (users[i]._id === id) {
                index = i;
                break;
            }
        }

        return index;
    };

    const exportCSV = () => {
        dt.current?.exportCSV();
    };

    const confirmDeleteSelected = async () => {
        if (selectedUsers && selectedUsers.length > 0) {
            try {
                const updatedUsers = await Promise.all(
                    selectedUsers.map(async (user) => {
                        await userService.changeUserStatus(user._id.toString(), false);
                        return { ...user, status: false };
                    })
                );
                setUsers((prevUsers) => prevUsers?.map((user) => updatedUsers.find((updatedUser) => updatedUser._id === user._id) || user) || null);
                toast.current?.show({ severity: 'success', summary: 'Successful', detail: 'Users Status Changed', life: 3000 });
            } catch (error) {
                toast.current?.show({ severity: 'error', summary: 'Error', detail: 'Failed to change user status' });
            }
        }
    };

    const deleteSelectedUsers = async () => {
        let _users = users?.filter((val) => !selectedUsers?.includes(val));
        setUsers(_users || null);
        setDeleteUsersDialog(false);
        setSelectedUsers(null);
        toast.current?.show({ severity: 'success', summary: 'Successful', detail: 'Users Deleted', life: 3000 });
    };

    const onInputChange = (e: React.ChangeEvent<HTMLInputElement>, name: string) => {
        const val = (e.target && e.target.value) || '';
        let _user = { ...user };

        if (name.startsWith('detail_user.')) {
            const detailUserField = name.split('.')[1];
            _user.detail_user = {
                ..._user.detail_user,
                [detailUserField]: val
            };
        } else {
            (_user as any)[name] = val;
        }

        setUser(_user);
    };

    const onMultiSelectChange = (e: { value: Base.Role[] }, name: string) => {
        const val = e.value;
        let _user = { ...user };
        (_user as any)[name] = val;

        setUser(_user);
    };

    const initFilters1 = () => {
        setFilters1({
            global: { value: null, matchMode: FilterMatchMode.CONTAINS },
            id: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.STARTS_WITH }]
            },
            representative: { value: null, matchMode: FilterMatchMode.IN },
            date: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.DATE_IS }]
            },
            balance: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.EQUALS }]
            },
            status: {
                operator: FilterOperator.OR,
                constraints: [{ value: null, matchMode: FilterMatchMode.EQUALS }]
            },
            activity: { value: null, matchMode: FilterMatchMode.BETWEEN }
        });
        setGlobalFilter('');
    };

    const leftToolbarTemplate = () => {
        return (
            <React.Fragment>
                <NewButton permissions={permissions} onClick={openNew} label={t('New')} />
                <DeleteButton permissions={permissions} onClick={confirmDeleteSelected} selected={selectedUsers || []} label={t('Delete')} />
            </React.Fragment>
        );
    };

    const rightToolbarTemplate = () => {
        return (
            <React.Fragment>
                {/* Không dùng p-button-help (tím): xuất dữ liệu là việc phụ, không
                    cần một màu riêng — để dạng viền cho nó lùi sau nút chính. */}
                <GenericButton label={t('Export')} icon="pi pi-upload" className="p-button-outlined p-button-secondary" onClick={exportCSV} />
            </React.Fragment>
        );
    };

    const userDialogFooter = (
        <React.Fragment>
            <GenericButton label={t('Cancel')} icon="pi pi-times" className="p-button-text" onClick={hideDialog} />
            <GenericButton label={t('Save')} icon="pi pi-check" className="p-button-text" onClick={saveUser} />
        </React.Fragment>
    );

    const deleteUserDialogFooter = (
        <React.Fragment>
            <GenericButton label={t('No')} icon="pi pi-times" className="p-button-text" onClick={hideDeleteUserDialog} />
            <GenericButton label={t('Yes')} icon="pi pi-check" className="p-button-text" onClick={changeUserStatus} />
        </React.Fragment>
    );

    const deleteUsersDialogFooter = (
        <React.Fragment>
            <GenericButton label={t('No')} icon="pi pi-times" className="p-button-text" onClick={hideDeleteUsersDialog} />
            <GenericButton label={t('Yes')} icon="pi pi-check" className="p-button-text" onClick={deleteSelectedUsers} />
        </React.Fragment>
    );

    const onGlobalFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setGlobalFilter(value);
        const filteredUsers = users?.filter((user) => user.detail_user.name.toLowerCase().includes(value.toLowerCase()) || user.username.toLowerCase().includes(value.toLowerCase()) || user.detail_user.user_code.toString().includes(value));
        setFilteredUsers(filteredUsers || null);
    };

    const header = // chưa có api search
        (
            <div className="table-header">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText type="text" placeholder={t('Search...')} />
                </span>
            </div>
        );

    /*    const statusBodyTemplate = (rowData: Base.User) => {
            return (
                <span className={`product-badge status-${rowData.status === true ? 'instock' : 'outofstock'}`}>
                    {rowData.status === true ? 'Active' : 'Deactivated'}
                </span>
            );
        }; */

    // Dùng <Tag> của PrimeReact thay cho <span> tự kẻ màu.
    //
    // Bản cũ ghi cứng #E7F3FF / #0D6EFD — nền xanh dương rất nhạt, tính cho giao
    // diện nền sáng, nên trên nền tối nó thành một mảng sáng chói. Tệ hơn là màu
    // đó TRÙNG với màu nút bấm, khiến "đang hoạt động" trông như một thứ bấm được.
    // Lục/đỏ mới đúng nghĩa còn/không hoạt động, và Tag tự lấy màu từ chủ đề.
    const statusBodyTemplate = (rowData: Base.User) => (
        <div className="flex justify-content-center">
            <Tag severity={rowData.status ? 'success' : 'danger'} value={rowData.status ? t('Active') : t('Deactivate')} />
        </div>
    );

    // `role-badge` không hề có định nghĩa CSS ở đâu trong dự án, nên các vai trò
    // trước giờ hiện ra như chữ trần dính liền nhau.
    const rolesBodyTemplate = (rowData: Base.User) => (
        <div className="flex align-items-center justify-content-center flex-wrap gap-1">
            {Array.isArray(rowData.roles) && rowData.roles.length > 0 ? (
                rowData.roles.map((role: Base.Role) => <Tag key={role._id} severity="info" value={role.name} />)
            ) : (
                <span style={{ color: 'var(--text-color-secondary)' }}>—</span>
            )}
        </div>
    );

    const UpdateByBodyTemplate = (rowData: Base.User) => {
        const renderUpdatedBy = () => {
            if (Array.isArray(rowData.updatedBy)) {
                return rowData.updatedBy.map((updatedBy, index) => (
                    <span key={updatedBy._id || index} className="mr-2">
                        {updatedBy.username ?? 'Guest'}
                    </span>
                ));
            } else if (rowData.updatedBy) {
                return <span className="mr-2">{(rowData.updatedBy as Base.User).username ?? 'Guest'}</span>;
            }
            return 'N/A';
        };

        return <div>{renderUpdatedBy()}</div>;
    };

    const CreateByBodyTemplate = (rowData: Base.User) => {
        return (
            <div>
                {Array.isArray(rowData.createdBy) ? (
                    rowData.createdBy.map((createdBy: any, index: number) => (
                        <span key={createdBy._id || index} className="mr-2">
                            {createdBy.username}
                        </span>
                    ))
                ) : rowData.createdBy ? (
                    <span className="mr-2">{(rowData.createdBy as any).username}</span>
                ) : (
                    'N/A'
                )}
            </div>
        );
    };

    const actionBodyTemplate = (rowData: Base.User) => {
        return (
            <div className="flex gap-2 justify-content-center">
                <React.Fragment>
                    <GenericButton
                        onClick={() => editUser(rowData)}
                        className="edit-icon"
                        style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: 0
                        }}
                        aria-label={t('Edit user')}
                        data-pr-tooltip={t('Edit')}
                    >
                        <FaPencilAlt
                            size={20}
                            style={{
                                color: 'var(--primary-color)',
                                marginRight: '10px',
                                width: '20px',
                                height: '21px'
                            }}
                        />
                    </GenericButton>
                </React.Fragment>
                <React.Fragment>
                    <GenericButton
                        onClick={() => confirmDeleteUser(rowData)}
                        className="delete-icon"
                        style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: 0
                        }}
                        aria-label={t('Delete user')}
                        data-pr-tooltip={t('Delete')}
                    >
                        <FaUserLock
                            size={20}
                            style={{
                                color: 'var(--primary-color)',
                                width: '20px',
                                height: '21px'
                            }}
                        />
                    </GenericButton>
                </React.Fragment>
            </div>
        );
    };

    const formatDate = (value: string) => {
        const date = new Date(value);
        if (!isValid(date)) {
            return 'Invalid date';
        }
        return format(date, 'dd/MM/yyyy HH:mm:ss');
    };

    const hideDetailDialog = () => {
        setDetailDialog(false);
        setSelectedUser(null);
    };

    const showDetailDialog = (user: Base.User) => {
        setSelectedUser(user);
        setDetailDialog(true);
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            setSelectedFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setPreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handlePageChange = (event: any) => {
        const currentPage = Math.floor(event.first / event.rows) + 1;
        setPage(currentPage);
        setRows(event.rows);
    };

    return (
        <>
            <div className="layout-main">
                <div className="col-12">
                    <BreadCrumb home={breadcrumbHome} model={breadcrumbItems} />
                    <div
                        className="card"
                        style={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px'
                        }}
                    >
                        {/* Tiêu đề trước đây là chuỗi tiếng Việt ghi cứng kèm biểu
                            tượng 50px — không dịch được, và to gấp đôi tiêu đề của
                            mọi trang khác. Dùng chung kiểu .page-head để các trang
                            trông như cùng một hệ thống. */}
                        <div className="page-head">
                            <div>
                                <h1 className="page-head-title">{t('User management')}</h1>
                                {!loading && <div className="page-head-count">{`${(filteredUsers || users || []).length} ${t('Users')}`}</div>}
                            </div>
                        </div>

                        <Toast ref={toast} />
                        <Toolbar className="mb-3" left={leftToolbarTemplate} right={rightToolbarTemplate}></Toolbar>

                        {/* Bảng gọn (26/10/2026): cột phụ tự ẩn khi bảng hẹp (lớp col-hide-*,
                            đo theo bề ngang bảng); bấm vào dòng mở hộp Chi tiết người dùng
                            — thay cho cột "Chi tiết" chỉ có một biểu tượng con mắt. */}
                        <div className="entity-table-wrap">
                        <DataTable
                            ref={dt}
                            value={filteredUsers || users || []}
                            selection={selectedUsers}
                            onSelectionChange={(e) => setSelectedUsers(e.value as Base.User[])}
                            dataKey="_id"
                            rows={rows}
                            rowsPerPageOptions={[5, 10, 25]}
                            size="small"
                            globalFilterFields={['detail_user.name', 'username', 'detail_user.user_code']}
                            globalFilter={globalFilter}
                            header={header}
                            responsiveLayout="scroll"
                            removableSort
                            loading={loading}
                            emptyMessage={t('No users found')}
                            className="p-datatable-gridlines"
                            onRowClick={(e) => {
                                // Ô chọn và nút thao tác làm việc của chúng, không mở chi tiết.
                                const dich = e.originalEvent?.target as HTMLElement | null;
                                if (dich?.closest?.('.p-checkbox, .p-selection-column, button, a, .p-column-filter, .edit-icon')) return;
                                showDetailDialog(e.data as Base.User);
                            }}
                            rowClassName={() => 'row-clickable'}
                        >
                            <Column selectionMode="multiple" headerStyle={{ width: '3rem' }}></Column>
                            <Column
                                field="detail_user.name"
                                header={t('Full name')}
                                filter
                                sortable
                                body={(u: Base.User) => (
                                    <div>
                                        {u.detail_user?.name}
                                        {/* Cột Trạng thái ẩn trên điện thoại thì nhãn theo xuống dưới tên. */}
                                        <div className="show-below-sm mt-1">
                                            <Tag severity={u.status ? 'success' : 'danger'} value={u.status ? t('Active') : t('Deactivate')} />
                                        </div>
                                    </div>
                                )}
                            ></Column>
                            <Column field="detail_user.user_code" header={t('Staff code')} filter sortable className="col-hide-lg" headerClassName="col-hide-lg"></Column>
                            <Column field="username" header={t('Username')} filter sortable className="col-hide-md" headerClassName="col-hide-md"></Column>
                            <Column field="roles" header={t('Role')} body={rolesBodyTemplate} sortable className="col-hide-sm" headerClassName="col-hide-sm"></Column>
                            <Column field="status" header={t('Status')} body={statusBodyTemplate} sortable style={{ width: '8rem' }} className="col-hide-sm" headerClassName="col-hide-sm"></Column>
                            <Column header={t('Actions')} body={actionBodyTemplate} style={{ width: '7rem', textAlign: 'center' }}></Column>
                        </DataTable>
                        </div>
                        <Paginator first={(page - 1) * rows} rows={rows} totalRecords={totalRecords} rowsPerPageOptions={[5, 10, 15]} onPageChange={handlePageChange} />
                    </div>

                    {/* User Details Dialog */}
                    <Dialog
                        visible={detailDialog}
                        breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }} style={{ width: '500px' }}
                        header={t('User details')}
                        modal
                        onHide={hideDetailDialog}
                        footer={
                            <div className="flex justify-content-end">
                                <Button label={t('Close')} icon="pi pi-times" outlined onClick={hideDetailDialog} />
                            </div>
                        }
                    >
                        {selectedUser && (
                            <div className="grid">
                                <div className="col-12">
                                    <div className="flex flex-column gap-3">
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Họ tên:</span>
                                            <span>{selectedUser.detail_user?.name || 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Mã nhân viên:</span>
                                            <span>{selectedUser.detail_user?.user_code || 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Tên đăng nhập:</span>
                                            <span>{selectedUser.username || 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Ngày sinh:</span>
                                            <span>{selectedUser.detail_user?.birth_date ? format(new Date(selectedUser.detail_user.birth_date), 'dd/MM/yyyy') : 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Địa chỉ:</span>
                                            <span>{selectedUser.detail_user?.address || 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Giới tính:</span>
                                            <span>{selectedUser.detail_user?.gender || 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Vai trò:</span>
                                            <span>
                                                {selectedUser.roles && selectedUser.roles.length > 0
                                                    ? selectedUser.roles.map((role: any, index: number) => (
                                                          <span key={index}>
                                                              {role.name}
                                                              {index < selectedUser.roles.length - 1 && ', '}
                                                          </span>
                                                      ))
                                                    : 'N/A'}
                                            </span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">{t('Status')}:</span>
                                            <Tag
                                                value={selectedUser.status ? t('Active') : t('Inactive')}
                                                severity={selectedUser.status ? 'success' : 'danger'}
                                                style={{ borderRadius: '20px', padding: '4px 12px' }}
                                            />
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Ngày tạo:</span>
                                            <span>{selectedUser.createdAt ? format(new Date(selectedUser.createdAt), 'dd/MM/yy HH:mm:ss') : 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Người tạo:</span>
                                            <span>{selectedUser.createdBy ? (selectedUser.createdBy as any).username : 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Ngày cập nhật:</span>
                                            <span>{selectedUser.updatedAt ? format(new Date(selectedUser.updatedAt), 'dd/MM/yy HH:mm:ss') : 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-content-between">
                                            <span className="font-bold">Người cập nhật:</span>
                                            <span>{selectedUser.updatedBy ? (selectedUser.updatedBy as any).username : 'N/A'}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </Dialog>

                    <Dialog visible={deleteUserDialog} breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }} style={{ width: '450px' }} header={t('Confirm')} modal footer={deleteUserDialogFooter} onHide={hideDeleteUserDialog}>
                        <div className="confirmation-content">
                            <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem' }} />
                            {user && (
                                <span>
                                    Bạn có chắc chắn muốn thay đổi trạng thái <strong>{user.username}</strong>
                                </span>
                            )}
                        </div>
                    </Dialog>

                    <Dialog visible={deleteUsersDialog} breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }} style={{ width: '450px' }} header={t('Confirm')} modal footer={deleteUsersDialogFooter} onHide={hideDeleteUsersDialog}>
                        <div className="confirmation-content">
                            <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem' }} />
                            {selectedUsers && <span>Bạn có chắc chắn muốn tiếp tục không?</span>}
                        </div>
                    </Dialog>

                    <Dialog visible={userDialog} breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }} style={{ width: '450px' }} header={user._id ? t('Edit account') : t('Add account')} modal className="p-fluid" footer={userDialogFooter} onHide={hideDialog}>
                        <div className="field">
                            <label htmlFor="name">Họ tên<Req /></label>
                            <InputText id="name" value={user.detail_user?.name || ''} onChange={(e) => onInputChange(e, 'detail_user.name')} className={classNames({ 'p-invalid': submitted && !user.detail_user?.name })} />
                            {submitted && !user.detail_user?.name && <small className="p-error">Họ tên là bắt buộc.</small>}
                        </div>

                        <div className="field">
                            <label htmlFor="username">Tên đăng nhập<Req /></label>
                            <InputText id="username" value={user.username} onChange={(e) => onInputChange(e, 'username')} className={classNames({ 'p-invalid': submitted && !user.username })} />
                            {submitted && !user.username && <small className="p-error">Tên đăng nhập là bắt buộc.</small>}
                        </div>

                        <div className="field">
                            {/* Chỉ bắt buộc khi TẠO MỚI: sửa người dùng cũ mà để trống
                                nghĩa là giữ nguyên mật khẩu hiện tại. */}
                            <label htmlFor="password">Mật khẩu{!user._id && <Req />}</label>
                            <InputText id="password" type="password" value={user.password || ''} onChange={(e) => onInputChange(e, 'password')} className={classNames({ 'p-invalid': submitted && !user.password && !user._id })} />
                            {submitted && !user.password && !user._id && <small className="p-error">Mật khẩu là bắt buộc cho người dùng mới.</small>}
                        </div>

                        <div className="field">
                            <label>Upload ảnh</label>
                            <div className="flex align-items-center border-1 border-round p-3 gap-3 surface-border">
                                <i className="pi pi-download text-primary" style={{ fontSize: '1.5rem' }}></i>
                                <input type="file" accept="image/*" onChange={handleFileChange} style={{ display: 'none' }} id="file-upload" />
                                <label htmlFor="file-upload" className="text-primary" style={{ cursor: 'pointer' }}>
                                    Chọn ảnh
                                </label>
                            </div>
                            {preview && (
                                <div className="image-preview">
                                    <img src={preview} alt="Preview" style={{ maxWidth: '100%', marginTop: '10px' }} />
                                </div>
                            )}
                        </div>

                        <div className="field">
                            <label htmlFor="roles">Vai trò<Req /></label>
                            {/* CreateUserSchema đòi roles có ít nhất 1 phần tử, nhưng ô này
                                trước đây không kiểm gì — để trống rồi bấm Lưu thì lỗi mới
                                từ máy chủ trả về. */}
                            <MultiSelect
                                id="roles"
                                value={user.roles}
                                options={roles}
                                onChange={(e) => onMultiSelectChange(e, 'roles')}
                                placeholder={t('Choose role')}
                                display="chip"
                                className={classNames({ 'p-invalid': submitted && !user.roles?.length })}
                            />
                            {submitted && !user.roles?.length && <small className="p-error">Vai trò là bắt buộc.</small>}
                        </div>

                        <div className="field">
                            <label htmlFor="user_code">Mã nhân viên<Req /></label>
                            <InputText id="user_code" value={user.detail_user?.user_code || ''} onChange={(e) => onInputChange(e, 'detail_user.user_code')} className={classNames({ 'p-invalid': submitted && !user.detail_user?.user_code })} />
                            {submitted && !user.detail_user?.user_code && <small className="p-error">Mã nhân viên là bắt buộc.</small>}
                        </div>

                        <div className="field">
                            <label htmlFor="birth_date">Ngày sinh<Req /></label>
                            <Calendar
                                showButtonBar
                                showIcon
                                id="birth_date"
                                value={user.detail_user?.birth_date ? new Date(user.detail_user.birth_date) : null}
                                onChange={(e) => {
                                    const customEvent = {
                                        target: {
                                            value: e.value ? e.value.toISOString() : ''
                                        }
                                    } as React.ChangeEvent<HTMLInputElement>;
                                    onInputChange(customEvent, 'detail_user.birth_date');
                                }}
                                dateFormat="dd/mm/yy"
                                placeholder={t('Choose birth date')}
                            />
                        </div>

                        <div className="field">
                            <label htmlFor="gender">Giới tính<Req /></label>
                            <div className="grid">
                                <div className="col-12 md:col-4">
                                    <div className="field-radiobutton">
                                        <RadioButton
                                            inputId="Male"
                                            name="gender"
                                            value="Male"
                                            checked={user.detail_user.gender === 'Male'}
                                            onChange={(e) => onInputChange({ target: { value: e.value } } as React.ChangeEvent<HTMLInputElement>, 'detail_user.gender')}
                                        />
                                        <label htmlFor="Male">Nam</label>
                                    </div>
                                </div>
                                <div className="col-12 md:col-4">
                                    <div className="field-radiobutton">
                                        <RadioButton
                                            inputId="Female"
                                            name="gender"
                                            value="Female"
                                            checked={user.detail_user.gender === 'Female'}
                                            onChange={(e) => onInputChange({ target: { value: e.value } } as React.ChangeEvent<HTMLInputElement>, 'detail_user.gender')}
                                        />
                                        <label htmlFor="Female">Nữ</label>
                                    </div>
                                </div>
                                <div className="col-12 md:col-4">
                                    <div className="field-radiobutton">
                                        <RadioButton
                                            inputId="Other"
                                            name="gender"
                                            value="Other"
                                            checked={user.detail_user.gender === 'Other'}
                                            onChange={(e) => onInputChange({ target: { value: e.value } } as React.ChangeEvent<HTMLInputElement>, 'detail_user.gender')}
                                        />
                                        <label htmlFor="other">Khác</label>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="field">
                            <label htmlFor="address">Địa chỉ<Req /></label>
                            <InputText id="address" value={user.detail_user.address} onChange={(e) => onInputChange(e, 'detail_user.address')} className={classNames({ 'p-invalid': submitted && !user.detail_user?.address })} />
                            {submitted && !user.detail_user?.address && <small className="p-error">Địa chỉ là bắt buộc.</small>}
                        </div>

                        {/* <div className="field">
                        <div className="flex align-items-center">
                            <Checkbox
                                checked={user.status}
                                onChange={(e) => setUser({ ...user, status: e.checked || false })} />
                            <label htmlFor="status" className="ml-2">Active</label>
                        </div>
                    </div> */}
                    </Dialog>
                </div>
            </div>
            <style jsx global>{`
                .custom-paginator {
                    display: flex;
                    justify-content: flex-end;
                }
                .p-paginator {
                    justify-content: flex-end !important;
                }
                .p-datatable-wrapper {
                    margin-bottom: 0.5rem;
                }
                .p-column-header-content {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .p-dropdown-label {
                    padding-right: 2rem !important;
                }
            `}</style>
        </>
    );
};

export default Crud;
