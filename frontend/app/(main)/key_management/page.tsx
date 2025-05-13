'use client';

// React and Next.js imports
import React, { useEffect, useRef, useState } from "react";

// Utility libraries
import { format, isValid } from 'date-fns';
import { CopyToClipboard } from 'react-copy-to-clipboard';

// Material UI components
import { Box } from "@mui/material";

// PrimeReact components
import { BreadCrumb } from "primereact/breadcrumb";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { Toast } from "primereact/toast";

// Icons
import { FiEye, FiKey } from "react-icons/fi";
import { LuPencil } from "react-icons/lu";
import { MdDelete } from "react-icons/md";

// Services
import KeyService from "@/modules/admin/service/KeyService";

// Types
import { Base } from "@/types";

// Custom components
import GenericButton from "@/layout/components/GenericButton";
import SearchFilter from "@/layout/components/SearchFilter";

interface DataTableStateEvent {
    first: number;
    rows: number;
    page?: number;
    pageCount?: number;
}

const KeyManagement = () => {
    const [totalRecords, setTotalRecords] = useState(0);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState(10);
    const [dialogVisible, setDialogVisible] = useState(false);
    const [addDialogVisible, setAddDialogVisible] = useState(false);
    const [renewDialogVisible, setRenewDialogVisible] = useState(false);
    const [selectedRow, setSelectedRow] = useState<Base.Key | null>(null);
    const [renewDays, setRenewDays] = useState<number | null>(null);
    const [keys, setKeys] = useState<Base.Key[]>([]);
    const [newKey, setNewKey] = useState<number | null>(null);
    const toast = useRef<Toast>(null);

    const dt = useRef<DataTable<any>>(null);

    const breadcrumbHome = { icon: "pi pi-home", to: "/" };
    const breadcrumbItems = [
        { label: "Quản lý thiết bị" },
        { label: "Danh sách key" }
    ];

    const sortByCreatedAt = (data: Base.Key[]) => {
        return [...data].sort((a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    };

    const loadKeys = async (page: number, rows: number) => {
        setLoading(true);
        try {
            const response = await KeyService.getKeys(page, rows);
            const sortedData = sortByCreatedAt(response.data);
            setKeys(sortedData);
            setTotalRecords(response.total);
        } catch (error) {
            console.error('Failed to fetch keys:', error);
            toast.current?.show({
                severity: 'error',
                summary: 'Error',
                detail: 'Không thể tải danh sách khóa',
                life: 3000
            });
        }
        setLoading(false);
    };

    useEffect(() => {
        loadKeys(page, rows);
    }, [page, rows]);

    const createKeys = async () => {
        if (newKey === null || newKey <= 0 || newKey > 20) {
            toast.current?.show({
                severity: 'error',
                summary: 'Error',
                detail: 'Số khóa phải lớn hơn 0 và bé hơn 20',
                life: 3000
            });
            return;
        }

        try {
            setLoading(true);
            const result = await KeyService.createKeys(Number(newKey));

            if (result.data && result.data.length > 0) {
                const newData = sortByCreatedAt([...result.data, ...keys]);
                setKeys(newData.slice(0, rows));
                setTotalRecords(prev => prev + result.data.length);
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: `Đã tạo thành công ${result.data.length} khóa`,
                    life: 3000
                });
            }

            setAddDialogVisible(false);
            setNewKey(null);
            setPage(1);
        } catch (error) {
            console.error("Failed to create keys:", error);
            toast.current?.show({
                severity: 'error',
                summary: 'Error',
                detail: 'Đã xảy ra lỗi khi tạo khóa',
                life: 3000
            });
        } finally {
            setLoading(false);
        }
    };

    const actionBodyTemplate = (rowData: Base.Key) => {
        return (
            <div className="flex align-items-center gap-3">
                <LuPencil
                    style={{ fontSize: "1.5rem", cursor: "pointer", color: "#007bff" }}
                    title="Chỉnh sửa"
                    onClick={() => {
                        setSelectedRow(rowData);
                        setRenewDialogVisible(true);
                    }}
                />
                <MdDelete style={{ fontSize: "1.5rem", cursor: "pointer", color: "#dc3545" }} title="Xóa key" />
            </div>
        );
    };

    const statusBodyTemplate = (rowData: Base.Key) => {
        return <span className={`product-badge status-${rowData.status === 'USED' ? 'instock' : 'outofstock'}`}>{rowData.status === 'UNUSED' ? 'UNUSED' : 'USED'}</span>;
    };

    const onPageChange = (event: DataTableStateEvent) => {
        setPage((event.page ?? 0) + 1);
        setRows(event.rows);
    };

    const toggleRowExpansion = (rowData: Base.Key) => {
        setSelectedRow(rowData);
        setDialogVisible(true);
    };

    const moreInfoBodyTemplate = (rowData: Base.Key) => {
        return (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
                <FiEye
                    style={{ fontSize: "1.5rem", cursor: "pointer", color: "#007bff" }}
                    title="Xem thêm"
                    onClick={() => toggleRowExpansion(rowData)}
                />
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

    const Copy = (rowData: Base.Key) => {
        return (
            <div className="flex align-items-center">
                <span>{rowData.key_value}</span>
                <CopyToClipboard text={rowData.key_value}>
                    <GenericButton icon="pi pi-copy" className="p-button-rounded p-button-text p-button-plain" />
                </CopyToClipboard>
            </div>
        );
    };
    const extendLifetime = async () => {
        if (!selectedRow) {
            toast.current?.show({
                severity: 'error',
                summary: 'Error',
                detail: 'Không tìm thấy khóa được chọn',
                life: 3000
            });
            return;
        }

        if (renewDays === null || renewDays <= 0) {
            toast.current?.show({
                severity: 'error',
                summary: 'Error',
                detail: 'Số ngày gia hạn phải lớn hơn 0',
                life: 3000
            });
            return;
        }

        try {
            setLoading(true);
            // Giả sử có API gia hạn khóa
            // await KeyService.extendKeyLifetime(selectedRow.id, renewDays);

            toast.current?.show({
                severity: 'success',
                summary: 'Thành công',
                detail: `Đã gia hạn thành công khóa thêm ${renewDays} ngày`,
                life: 3000
            });

            setRenewDialogVisible(false);
            setSelectedRow(null);
            setRenewDays(null);
            // Reload data after successful extension
            await loadKeys(page, rows);
        } catch (error) {
            console.error("Failed to extend key lifetime:", error);
            toast.current?.show({
                severity: 'error',
                summary: 'Error',
                detail: 'Đã xảy ra lỗi khi gia hạn khóa',
                life: 3000
            });
        } finally {
            setLoading(false);
        }
    };

    const handleSearch = (searchParams: any) => {
        console.log('Searching with params:', searchParams); // query search làm sau
    };

    return (
        <div className="layout-main">
            <Toast ref={toast} />
            <BreadCrumb home={breadcrumbHome} model={breadcrumbItems} />
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: "10px", paddingBottom: "10px" }}>
                    <FiKey size={50} />
                    <h2>Quản lý khóa</h2>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <div style={{ marginLeft: "auto" }}>
                        <GenericButton
                            label="Thêm khóa"
                            icon="pi pi-plus"
                            className="p-button-primary"
                            onClick={() => setAddDialogVisible(true)}
                        />
                    </div>
                </Box>
                <SearchFilter onSearch={handleSearch} />
                <DataTable
                    ref={dt}
                    value={keys}
                    paginator
                    rows={rows}
                    totalRecords={totalRecords}
                    rowsPerPageOptions={[5, 10, 15]}
                    lazy
                    first={(page - 1) * rows}
                    onPage={onPageChange}
                    loading={loading}
                    showGridlines
                >
                    <Column field="key_value" header="Giá trị khóa" body={Copy} />
                    <Column field="exp" header="Số ngày hiệu lực" bodyStyle={{ textAlign: 'center' }} />
                    <Column field="status" header="Trạng thái" body={statusBodyTemplate} bodyStyle={{ textAlign: 'center' }} />
                    <Column body={moreInfoBodyTemplate} header="Xem thêm" />
                    <Column body={actionBodyTemplate} header="Thao tác" bodyStyle={{ textAlign: 'center' }} />
                </DataTable>

                <Dialog
                    visible={dialogVisible}
                    onHide={() => setDialogVisible(false)}
                    header="Thông tin chi tiết"
                >
                    {selectedRow && (
                        <div>
                            <p><strong>Created By:</strong> {selectedRow.created_by ?? "N/A"}</p>
                            <p><strong>Updated By:</strong> {selectedRow.updated_by ?? "N/A"}</p>
                            <p><strong>Workstation Link:</strong> {selectedRow.workstation_link ?? "N/A"}</p>
                            <p><strong>Created At:</strong> {formatDate(selectedRow.createdAt)}</p>
                            <p><strong>Updated At:</strong> {formatDate(selectedRow.updatedAt)}</p>
                        </div>
                    )}
                </Dialog>
                <Dialog
                    visible={renewDialogVisible}
                    onHide={() => {
                        setRenewDialogVisible(false);
                        setRenewDays(null);
                    }}
                    header="Gia hạn khóa"
                >
                    <div>
                        <span>Nhập số ngày gia hạn:</span>
                        <InputNumber
                            value={renewDays}
                            onValueChange={(e) => setRenewDays(e.value ?? null)}
                            style={{ width: "100%" }}
                        />
                        <div style={{ marginTop: "10px", textAlign: "right" }}>
                            <GenericButton
                                label="Gia hạn"
                                className="p-button-primary"
                                onClick={extendLifetime}
                                disabled={renewDays === null || renewDays <= 0}
                            />
                        </div>
                    </div>
                </Dialog>

                <Dialog
                    visible={addDialogVisible}
                    onHide={() => {
                        setAddDialogVisible(false);
                        setNewKey(null);
                    }}
                    header="Thêm khóa mới"
                >
                    <div style={{ display: "flex", flexDirection: "column" }}>
                        <span>Nhập số khóa cần tạo:</span>
                        <InputNumber
                            value={newKey}
                            onValueChange={(e) => setNewKey(e.value ?? null)}
                            style={{ width: "100%" }}
                        />
                        <div style={{ marginTop: "10px", textAlign: "right" }}>
                            <GenericButton
                                label="Thêm"
                                className="p-button-primary"
                                onClick={createKeys}
                                disabled={newKey === null || newKey <= 0}
                            />
                        </div>
                    </div>
                </Dialog>
            </div>
        </div>
    );
};

export default KeyManagement;