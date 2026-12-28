'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Checkbox } from 'primereact/checkbox';
import { Toast } from 'primereact/toast';
import { confirmDialog, ConfirmDialog } from 'primereact/confirmdialog';
import { Dialog } from 'primereact/dialog';
import { InputText } from 'primereact/inputtext';
import { InputSwitch } from 'primereact/inputswitch';
import { Button } from 'primereact/button';
import { Tag } from 'primereact/tag';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';

import RoleService from '../../../modules/admin/service/RoleService';
import PermissionService from '../../../modules/admin/service/PermissionService';

import { withPermissions } from '../withPermissions';
import { Permissions } from '@/enums/permissions.enums';

/**
 * Vai trò & quyền — dọn lại 2/10/2026.
 *
 * Trước đây là một bảng phẳng 51 dòng tên mã ("device_test_index.add"), mô tả
 * kiểu "Description for …", lẫn cả quyền của các mô-đun thử nghiệm mà hệ thống
 * camera không có (workstation, test_request, sample_type…). Nút bút chì cạnh
 * tên vai trò chỉ hiện một thông báo "Editing role", không làm gì.
 *
 * Giờ: nhóm theo khu vực, mỗi quyền một câu tiếng Việt; quyền của mô-đun không
 * dùng thì ẨN (không xoá — vai trò nào đang có thì vẫn giữ nguyên khi lưu); vai
 * trò "toàn quyền" hiện một công tắc thay cho 30 ô đã tích sẵn; chỉ bật nút Lưu
 * khi có thay đổi.
 */

// Mô-đun có trong hệ thống camera, theo thứ tự hiện. Mô-đun không nằm ở đây là
// phần thử nghiệm còn sót từ bản mẫu — ẩn đi.
const NHOM: Record<string, string> = {
    device: 'Camera',
    user: 'Người dùng',
    role: 'Vai trò',
    permission: 'Quyền',
    access_history: 'Lịch sử truy cập'
};

const HANH_DONG: Record<string, string> = {
    list_all: 'Xem danh sách',
    get: 'Xem chi tiết',
    add: 'Thêm mới',
    edit: 'Sửa',
    edit_many: 'Sửa nhiều mục cùng lúc',
    change_status: 'Bật / tắt',
    delete: 'Xoá',
    delete_many: 'Xoá nhiều mục cùng lúc',
    test_connection: 'Kiểm tra kết nối',
    connect: 'Bật camera',
    disconnect: 'Tắt camera'
};

interface Quyen {
    _id: string;
    name: string;
    description?: string;
}
interface VaiTro {
    _id: string;
    name: string;
    status?: boolean;
    grantAll?: boolean;
    permissions: string[];
}
type DongQuyen = Quyen & { nhom: string; thuTu: number; moTa: string };

const RolePermissionTable = () => {
    const toast = useRef<Toast>(null);
    const roleService = useMemo(() => new RoleService(), []);
    const permissionService = useMemo(() => new PermissionService(), []);

    const [roles, setRoles] = useState<VaiTro[]>([]);
    const [goc, setGoc] = useState<string>('');
    const [permissions, setPermissions] = useState<Quyen[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [roleDialog, setRoleDialog] = useState(false);
    const [newRoleName, setNewRoleName] = useState('');

    const baoLoi = (detail: string) => toast.current?.show({ severity: 'error', summary: 'Lỗi', detail });
    const baoXong = (detail: string) => toast.current?.show({ severity: 'success', summary: 'Đã lưu', detail });

    const napVaiTro = async () => {
        const res = await roleService.getRoles(1, 100);
        const ds: VaiTro[] = (res.data ?? [])
            .filter((r: any) => r.status !== false)
            .map((r: any) => ({ ...r, permissions: (r.permissions ?? []).map((p: any) => String(p?._id ?? p)) }));
        setRoles(ds);
        setGoc(JSON.stringify(ds));
    };

    useEffect(() => {
        (async () => {
            try {
                const [, p] = await Promise.all([napVaiTro(), permissionService.getPermissions(1, 500)]);
                setPermissions(p.permissions ?? []);
            } catch {
                baoLoi('Không tải được danh sách vai trò hoặc quyền.');
            } finally {
                setLoading(false);
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const thuTuNhom = Object.keys(NHOM);
    const dong: DongQuyen[] = useMemo(
        () =>
            permissions
                .map((p) => {
                    const [mod, act] = p.name.split('.');
                    return {
                        ...p,
                        _id: String(p._id),
                        nhom: NHOM[mod] ?? '',
                        thuTu: thuTuNhom.indexOf(mod) * 100 + Object.keys(HANH_DONG).indexOf(act),
                        moTa: HANH_DONG[act] ?? act
                    };
                })
                .filter((p) => p.nhom)
                .sort((a, b) => a.thuTu - b.thuTu),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [permissions]
    );

    const coThayDoi = JSON.stringify(roles) !== goc;

    const doiQuyen = (roleId: string, permId: string) =>
        setRoles((ds) =>
            ds.map((r) =>
                r._id !== roleId ? r : { ...r, permissions: r.permissions.includes(permId) ? r.permissions.filter((x) => x !== permId) : [...r.permissions, permId] }
            )
        );

    const doiToanQuyen = (roleId: string, bat: boolean) =>
        setRoles((ds) =>
            ds.map((r) =>
                r._id !== roleId
                    ? r
                    : // Tắt "toàn quyền" thì bắt đầu từ chỗ đang thấy: tích sẵn mọi quyền đang hiện,
                      // để không vô tình tước hết quyền của vai trò chỉ bằng một cú bấm.
                      { ...r, grantAll: bat, permissions: bat ? r.permissions : Array.from(new Set([...r.permissions, ...dong.map((d) => d._id)])) }
            )
        );

    const luu = async () => {
        setSaving(true);
        try {
            const truoc: VaiTro[] = JSON.parse(goc || '[]');
            for (const r of roles) {
                const cu = truoc.find((x) => x._id === r._id);
                if (cu && JSON.stringify(cu) === JSON.stringify(r)) continue;
                await roleService.updateRole(r._id, { name: r.name, permissions: r.permissions, grantAll: !!r.grantAll });
            }
            setGoc(JSON.stringify(roles));
            baoXong('Đã lưu phân quyền.');
        } catch {
            baoLoi('Không lưu được thay đổi.');
        } finally {
            setSaving(false);
        }
    };

    const themVaiTro = async () => {
        const ten = newRoleName.trim();
        if (!ten) return;
        try {
            await roleService.createRole(ten);
            await napVaiTro();
            setRoleDialog(false);
            baoXong(`Đã thêm vai trò "${ten}".`);
        } catch {
            baoLoi('Không thêm được vai trò (có thể tên đã tồn tại).');
        }
    };

    const tatVaiTro = (r: VaiTro) =>
        confirmDialog({
            message: `Vô hiệu hoá vai trò "${r.name}"? Người dùng mang vai trò này sẽ mất các quyền của nó.`,
            header: 'Xác nhận',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Vô hiệu hoá',
            rejectLabel: 'Huỷ',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await roleService.changeRoleStatus(r._id, false);
                    await napVaiTro();
                    toast.current?.show({ severity: 'warn', summary: 'Đã vô hiệu hoá', detail: r.name });
                } catch {
                    baoLoi('Không vô hiệu hoá được vai trò.');
                }
            }
        });

    const tieuDeNhom = (d: DongQuyen) => <span className="font-semibold">{d.nhom}</span>;

    return (
        <div className="layout-main">
            <Toast ref={toast} />
            <ConfirmDialog />

            <div className="page-head">
                <div>
                    <h1 className="page-head-title">Vai trò &amp; quyền</h1>
                    {!loading && <div className="page-head-count">{`${roles.length} vai trò · ${dong.length} quyền`}</div>}
                </div>
                <div className="flex align-items-center gap-2 flex-wrap">
                    <Button
                        label="Thêm vai trò"
                        icon="pi pi-plus"
                        outlined
                        onClick={() => {
                            setNewRoleName('');
                            setRoleDialog(true);
                        }}
                    />
                    <Button label={coThayDoi ? 'Lưu thay đổi' : 'Đã lưu'} icon="pi pi-check" disabled={!coThayDoi} loading={saving} onClick={luu} />
                </div>
            </div>

            <div className="filter-card">
                <DataTable value={dong} loading={loading} dataKey="_id" size="small" rowGroupMode="subheader" groupRowsBy="nhom" rowGroupHeaderTemplate={tieuDeNhom} scrollable emptyMessage="Không có quyền nào.">
                    <Column
                        header="Quyền"
                        style={{ minWidth: '14rem' }}
                        body={(d: DongQuyen) => (
                            <div>
                                <div>{d.moTa}</div>
                                <small className="text-500">{d.name}</small>
                            </div>
                        )}
                    />
                    {roles.map((r) => (
                        <Column
                            key={r._id}
                            style={{ minWidth: '10rem' }}
                            className="text-center"
                            headerClassName="center-datatable-header"
                            header={
                                <div className="flex flex-column align-items-center gap-1">
                                    <div className="flex align-items-center gap-1">
                                        <span>{r.name}</span>
                                        <Button icon="pi pi-ban" rounded text severity="danger" size="small" tooltip="Vô hiệu hoá vai trò" tooltipOptions={{ position: 'top' }} onClick={() => tatVaiTro(r)} />
                                    </div>
                                    <label className="flex align-items-center gap-2 text-sm font-normal">
                                        <InputSwitch checked={!!r.grantAll} onChange={(e) => doiToanQuyen(r._id, !!e.value)} />
                                        Toàn quyền
                                    </label>
                                </div>
                            }
                            body={(d: DongQuyen) =>
                                r.grantAll ? (
                                    <i className="pi pi-check text-green-500" title="Vai trò toàn quyền" />
                                ) : (
                                    <Checkbox checked={r.permissions.includes(d._id)} onChange={() => doiQuyen(r._id, d._id)} />
                                )
                            }
                        />
                    ))}
                </DataTable>
                {roles.some((r) => r.grantAll) && (
                    <div className="mt-3 text-sm text-600 flex align-items-center gap-2">
                        <Tag value="Toàn quyền" severity="success" />
                        dùng được mọi chức năng, kể cả chức năng thêm sau này. Tắt công tắc để chọn từng quyền.
                    </div>
                )}
            </div>

            <Dialog
                visible={roleDialog}
                breakpoints={{ '641px': '95vw' }}
                style={{ width: '420px' }}
                header="Thêm vai trò"
                modal
                className="p-fluid"
                onHide={() => setRoleDialog(false)}
                footer={
                    <>
                        <Button label="Huỷ" icon="pi pi-times" text onClick={() => setRoleDialog(false)} />
                        <Button label="Thêm" icon="pi pi-check" disabled={!newRoleName.trim()} onClick={themVaiTro} />
                    </>
                }
            >
                <div className="field">
                    <label htmlFor="roleName">Tên vai trò</label>
                    <InputText id="roleName" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && themVaiTro()} autoFocus />
                    <small className="text-500">Vai trò mới chưa có quyền nào — tích quyền ở bảng rồi bấm Lưu.</small>
                </div>
            </Dialog>
        </div>
    );
};

export default withPermissions(RolePermissionTable, [Permissions.LIST_ALL_ROLES, Permissions.LIST_ALL_PERMISSIONS]);
