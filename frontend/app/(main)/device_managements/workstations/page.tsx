'use client';

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';

import { Box } from "@mui/material";

import { BreadCrumb } from "primereact/breadcrumb";
import { InputText } from "primereact/inputtext";
import { Button } from "primereact/button";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Dialog } from 'primereact/dialog';

import { FiGrid } from "react-icons/fi";
import { LuPencil } from "react-icons/lu";
import { MdDelete } from "react-icons/md";

import WorkstationService from "@/modules/admin/service/WorkstationService";
import { Base } from "@/types";

import CreateWorkstattionForm from "@/layout/forms/WorkStation/CreateWorkstationForm";
import GenericButton from "@/layout/components/GenericButton";

interface DataTableStateEvent {
    first: number;
    rows: number;
    page?: number;
    pageCount?: number;
}

const WorkstationManagement = () => {
    const [workstations, setWorkstations] = useState<Base.WorkstationData[]>([]);
    const [filteredWorkstations, setFilteredWorkstations] = useState<Base.WorkstationData[]>([]);
    const [selectedWorkstations, setSelectedWorkstations] = useState<Base.WorkstationData[] | null>(null);
    const [totalRecords, setTotalRecords] = useState(0);
    const [displayBasic, setDisplayBasic] = useState(false);
    const [loading, setLoading] = useState(true);
    const router = useRouter();
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState(10);
    const dt = useRef<DataTable<any>>(null);
    const [globalFilter, setGlobalFilter] = useState<string | null>(null);

    const breadcrumbHome = { icon: "pi pi-home", to: "/" };
    const breadcrumbItems = [
        { label: "Quản lý thiết bị" },
        { label: "Danh sách máy trạm" }
    ];

    const basicDialogFooter = (
        <Button 
            type="button" 
            label="OK" 
            onClick={() => setDisplayBasic(false)} 
            icon="pi pi-check" 
            outlined 
        />
    );

    useEffect(() => {
        const loadWorkstations = async () => {
            setLoading(true);
            try {
                const { data } = await WorkstationService.getWorkstations();
                setWorkstations(data);
                setTotalRecords(data.length);
                setFilteredWorkstations(data.slice(0, rows));
            } catch (error) {
                console.error("Failed to load workstations:", error);
            } finally {
                setLoading(false);
            }
        };

        loadWorkstations();
    }, []);

    const actionBodyTemplate = (rowData: Base.WorkstationData) => {
        return (
            <div className="flex align-items-center gap-3">
                <LuPencil 
                    style={{ fontSize: "1.5rem", cursor: "pointer", color: "#007bff" }} 
                    title="Chỉnh sửa" 
                />
                <MdDelete 
                    style={{ fontSize: "1.5rem", cursor: "pointer", color: "#dc3545" }} 
                    title="Xóa máy trạm" 
                />
            </div>
        );
    };

    const UpdateByuserBodyTemplate = (rowData: Base.WorkstationData) => {
        return (
            <div className="flex align-items-center justify-content-center flex-wrap gap-2">
                {rowData.updatedBy?.username ? (
                    <span>{rowData.updatedBy.username}</span>
                ) : (
                    <span>N/A</span>
                )}
            </div>
        );
    };

    const dateBodyTemplate = (rowData: Base.WorkstationData, field: 'createdAt' | 'updatedAt') => {
        return (
            <div className="flex align-items-center justify-content-center flex-wrap gap-2">
                {rowData[field] ? (
                    <span>{format(new Date(rowData[field]), 'dd/MM/yy HH:mm:ss')}</span>
                ) : (
                    <span>N/A</span>
                )}
            </div>
        );
    };

    const createdAtBodyTemplate = (rowData: Base.WorkstationData) => {
        return dateBodyTemplate(rowData, 'createdAt');
    };

    const updatedAtBodyTemplate = (rowData: Base.WorkstationData) => {
        return dateBodyTemplate(rowData, 'updatedAt');
    };

    const onPageChange = (event: DataTableStateEvent) => {
        const newPage = (event.page ?? 0) + 1;
        const newRows = event.rows;
        setPage(newPage);
        setRows(newRows);

        const startIndex = (newPage - 1) * newRows;
        const endIndex = startIndex + newRows;
        setFilteredWorkstations(workstations.slice(startIndex, endIndex));
    };

    return (
        <div className="layout-main">
            <BreadCrumb home={breadcrumbHome} model={breadcrumbItems} />

            <div
                className="card"
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                }}
            >
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                    }}
                >
                    <FiGrid size={50} />
                    <h2>Quản lý máy trạm</h2>
                </Box>

                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                    }}
                >
                    <div>
                        <span className="p-input-icon-right" style={{ width: "250px" }}>
                            <InputText
                                type="text"
                                placeholder="Search"
                                style={{ width: "100%" }}
                                onInput={(e: React.ChangeEvent<HTMLInputElement>) => 
                                    setGlobalFilter(e.target.value)
                                }
                            />
                            <i className="pi pi-search" />
                        </span>
                    </div>

                    <div style={{ marginLeft: "auto" }}>
                        <Dialog 
                            visible={displayBasic} 
                            style={{ width: '30vw' }} 
                            modal 
                            onHide={() => setDisplayBasic(false)}
                        >
                            <CreateWorkstattionForm />
                        </Dialog>
                        <GenericButton
                            label="Thêm máy trạm"
                            icon="pi pi-plus"
                            className="p-button-success"
                            onClick={() => setDisplayBasic(true)}
                        />
                    </div>
                </Box>

                <DataTable
                    ref={dt}
                    value={filteredWorkstations}
                    rows={rows}
                    totalRecords={totalRecords}
                    lazy
                    loading={loading}
                    onSelectionChange={(e) => setSelectedWorkstations(e.value as Base.WorkstationData[])}
                    rowsPerPageOptions={[5, 10, 15]}
                    dataKey="_id"
                    paginator
                    showGridlines={true}
                    globalFilter={globalFilter}
                    first={(page - 1) * rows}
                    onPage={onPageChange}
                >
                    <Column field="_id" header="ID" sortable headerStyle={{ width: '100px', textAlign: 'center' }} style={{ minWidth: '12rem' }} className="text-center" />
                    <Column field="name" sortable header="Tên máy trạm" headerStyle={{ width: '200px', textAlign: 'center' }} style={{ minWidth: '12rem' }} className="text-center" />
                    <Column field="workstation_link" sortable header="Đường dẫn" headerStyle={{ width: '200px', textAlign: 'center' }} className="text-center" />
                    <Column field="createdBy.username" sortable header="Người tạo" headerStyle={{ width: '150px', textAlign: 'center' }} className="text-center" />
                    <Column field="updatedBy.username" sortable header="Người cập nhật" body={UpdateByuserBodyTemplate} headerStyle={{ width: '150px', textAlign: 'center' }} style={{ minWidth: '12rem' }} className="text-center" />
                    <Column field="createdAt" sortable header="Ngày tạo" body={createdAtBodyTemplate} headerStyle={{ width: '150px', textAlign: 'center' }} style={{ minWidth: '12rem' }} className="text-center" />
                    <Column field="updatedAt" sortable header="Ngày cập nhật" body={updatedAtBodyTemplate} headerStyle={{ width: '150px', textAlign: 'center' }}style={{ minWidth: '12rem' }}className="text-center"/>
                    <Column body={actionBodyTemplate} header="Thao tác" headerStyle={{ width: '150px', textAlign: 'center' }}className="text-center"/>
                </DataTable>
            </div>
        </div>
    );
};

export default WorkstationManagement;