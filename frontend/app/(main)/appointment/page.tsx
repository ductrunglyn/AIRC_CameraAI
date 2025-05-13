'use client';

import React, { useEffect, useState } from "react";
import { useRouter } from 'next/navigation';

import { format } from 'date-fns';

import {
    Box, DialogActions, DialogContent, DialogTitle, Tooltip
} from "@mui/material";

import { BreadCrumb } from "primereact/breadcrumb";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Dialog } from "primereact/dialog";
import { Paginator } from "primereact/paginator";

import {
    FaSitemap
} from "react-icons/fa";

import { GetTestRequest } from "@/app/api/TestsRequestApi";

import { Base } from "@/types";

import GenericButton from "@/layout/components/GenericButton";
import SearchFilter from "@/layout/components/SearchFilter";

const AppointmentAssign = () => {
    // State for managing test requests data
    const [testRequests, setTestRequests] = useState<Base.TestRequest[]>([]);
    const [totalRecords, setTotalRecords] = useState(0);
    const [loading, setLoading] = useState(true);

    // State for managing pagination
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);

    // State for UI interactions
    const [selectedRow, setSelectedRow] = useState<Base.TestRequest | null>(null);
    const [dialogVisible, setDialogVisible] = useState(false);

    // Navigation
    const router = useRouter();

    // Breadcrumb configuration
    const breadcrumbHome = { icon: "pi pi-home", to: "/" };
    const breadcrumbItems = [
        { label: "Quản lý chỉ định xét nghiệm" },
        { label: "Danh sách chỉ định" },
    ];

    const fetchTestRequests = async (page: number, limit: number) => {
        setLoading(true);
        const result = await GetTestRequest(page, limit);
        if (result) {
            setTestRequests(result.data);
            setTotalRecords(result.total);
        }
        setLoading(false);
    };

    useEffect(() => {
        fetchTestRequests(currentPage, rowsPerPage);
    }, [currentPage, rowsPerPage]);

    // const onPageChange = (event) => {
    //     setPage(event.page + 1);
    //     setRows(event.rows);
    // };

    const moreInfoTemplate = (rowData: any) => (
        <div className="flex justify-content-center">
            <i
                className="pi pi-eye"
                style={{ cursor: 'pointer', color: '#0D6EFD' }}
                onClick={() => showMoreInfo(rowData)}
                data-pr-tooltip="Xem chi tiết"
            />
        </div>
    );

    const showMoreInfo = (rowData: Base.TestRequest) => {
        setSelectedRow(rowData);
        setDialogVisible(true);
    };

    const hideDialog = () => {
        setDialogVisible(false);
        setSelectedRow(null);
    };

    const handleSearch = (searchParams: any) => {
        console.log('Searching with params:', searchParams); // query search làm sau
    };

    const handlePageChange = (event: any) => {
        const currentPage = Math.floor(event.first / event.rows) + 1;
        setCurrentPage(currentPage);
        setRowsPerPage(event.rows);
    };

    const statusBodyTemplate = (rowData: Base.TestRequest) => {
        const getStatusStyles = (status: string) => {
            switch (status) {
                case "Chưa xử lý":
                    return {
                        backgroundColor: '#FFE7E7', // Màu đỏ nhạt
                        color: '#DC3545', // Màu đỏ đậm
                        text: "Chưa xử lý",
                    };
                case "Chờ lấy mẫu":
                    return {
                        backgroundColor: '#FFF4E5', // Màu vàng cam nhạt
                        color: '#FD7E14', // Màu cam
                        text: "Chờ lấy mẫu",
                    };
                case "Chờ phân tích":
                    return {
                        backgroundColor: '#E7F3FF', // Màu xanh nhạt
                        color: '#0D6EFD', // Màu xanh đậm
                        text: "Chờ phân tích",
                    };
                default:
                    return {
                        backgroundColor: '#EAEAEA', // Màu xám nhạt
                        color: '#6C757D', // Màu xám
                        text: "Không xác định",
                    };
            }
        };

        const { backgroundColor, color, text } = getStatusStyles(String(rowData.status));

        return (
            <div className="flex justify-content-center">
                <span
                    className="status-badge"
                    style={{
                        backgroundColor: backgroundColor,
                        color: color,
                        padding: '4px 12px',
                        borderRadius: '4px',
                        fontSize: '14px',
                        fontWeight: '600',
                    }}
                >
                    {text}
                </span>
            </div>
        );
    };

    const priorityBodyTemplate = (rowData: Base.TestRequest) => {
        const getStatusStyles = (status: string) => {
            switch (status) {
                case "Chăm sóc cấp 1":
                    return {
                        backgroundColor: '#FFE7E7', // Màu đỏ nhạt
                        color: '#DC3545', // Màu đỏ đậm
                        text: "Chăm sóc cấp 1",
                    };
                case "Cấp cứu":
                    return {
                        backgroundColor: '#FFF4E5', // Màu vàng cam nhạt
                        color: '#FD7E14', // Màu cam
                        text: "Cấp cứu",
                    };
                case "Thường":
                    return {
                        backgroundColor: '#E7F3FF', // Màu xanh nhạt
                        color: '#0D6EFD', // Màu xanh đậm
                        text: "Thường",
                    };
                default:
                    return {
                        backgroundColor: '#EAEAEA', // Màu xám nhạt
                        color: '#6C757D', // Màu xám
                        text: "Không xác định",
                    };
            }
        };

        const { backgroundColor, color, text } = getStatusStyles(String(rowData.priority));

        return (
            <div className="flex justify-content-center">
                <span
                    className="status-badge"
                    style={{
                        backgroundColor: backgroundColor,
                        color: color,
                        padding: '4px 12px',
                        borderRadius: '4px',
                        fontSize: '14px',
                        fontWeight: '600',
                    }}
                >
                    {text}
                </span>
            </div>
        );
    };

    const renderTestListArray = (testListArray: any[]) => {
        return testListArray.map((item, index) => (
            <div key={index}>
                {item.test_list_name} - {item.test_request_code}
            </div>
        ));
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
                {/* Phần chứa tiêu đề */}
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        paddingBottom: "10px",
                        border: "none",
                    }}
                >
                    <FaSitemap size={50} />
                    <h1><strong>Danh sách chỉ định</strong></h1>
                </Box>
                <SearchFilter onSearch={handleSearch} />
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        bgcolor: "background-color",
                        padding: "10px",
                        borderRadius: "8px",
                        border: "none",
                    }}
                >
                    {/* Đẩy nút về bên phải */}
                    <div style={{ marginLeft: "auto", display: "flex", gap: "10px" }}>
                        <GenericButton
                            label="Nhập thủ công"
                            icon="pi pi-plus"
                            className="p-button-success"
                            rounded
                            onClick={() => router.push('/appointment/manual_input')}
                        />
                        <GenericButton
                            label="Quét barcode"
                            icon="pi pi-chart-bar"
                            className="p-button-info"
                            rounded
                        />
                    </div>
                </Box>

                <DataTable
                    value={testRequests}
                    rows={rowsPerPage}
                    totalRecords={totalRecords}
                    lazy loading={loading}
                    rowsPerPageOptions={[5, 10, 15]}
                    showGridlines
                    removableSort
                    onPage={(e) => { setCurrentPage((e.page ?? 0) + 1); setRowsPerPage(e.rows ?? 10); }}
                >
                    <Column header="Thông tin chi tiết" body={moreInfoTemplate} style={{ minWidth: '8rem', textAlign: 'center' }}></Column>
                    <Column field="id_external_system" header="Mã chỉ định" style={{ minWidth: '8rem', textAlign: 'center' }} />
                    <Column field="priority" header="Mức ưu tiên" body={priorityBodyTemplate} filter style={{ minWidth: '8rem', textAlign: 'center' }} />
                    <Column field="request_date" header="Thời gian chỉ định" filter sortable style={{ minWidth: '10rem', textAlign: 'center' }} />
                    <Column field="status" header="Trạng thái" body={statusBodyTemplate} sortable style={{ minWidth: '10rem', textAlign: 'center' }} />
                    <Column field="patient_infor.patient_name" header="Họ tên bệnh nhân" filter sortable style={{ minWidth: '12rem', textAlign: 'center' }} />
                    <Column field="patient_infor.patient_code" header="Mã bệnh nhân" filter style={{ minWidth: '12rem', textAlign: 'center' }} />
                    <Column field="patient_infor.phone" header="Số điện thoại" style={{ minWidth: '8rem' }} />
                    <Column field="test_request_test_list_array" header="Dịch vụ xét nghiệm" filter sortable style={{ minWidth: '16rem' }} body={(rowData) => renderTestListArray(rowData.test_request_test_list_array)} />
                    {/* <Column field="doctor_infor.doctor_name" header="Doctor Name" />
                <Column field="doctor_infor.department" header="Department" />
                <Column field="doctor_infor.diagnostic" header="Diagnostic" />
                <Column field="patient_infor.patient_code" header="Patient Code" />
                <Column field="patient_infor.patient_name" header="Patient Name" />
                <Column field="patient_infor.dob" header="DOB" />
                <Column field="patient_infor.gender" header="Gender" />
                <Column field="patient_infor.address" header="Address" />
                <Column field="patient_infor.phone" header="Phone" />
                <Column field="patient_infor.insurance_info.number_insurance" header="Insurance Number" />
                <Column field="patient_infor.insurance_info.start_date" header="Insurance Start Date" />
                <Column field="patient_infor.insurance_info.end_date" header="Insurance End Date" />
                <Column field="priority" header="Priority" />
                <Column field="status" header="Status" />
                <Column field="medical_record_code" header="Medical Record Code" />
                <Column field="test_request_test_list_array" header="Test List" />
                <Column field="createdBy" header="Created By" />
                <Column field="updatedBy" header="Updated By" />
                <Column field="request_date" header="Request Date" />
                <Column field="createdAt" header="Created At" />
                <Column field="updatedAt" header="Updated At" />
                <Column field="test_request_code" header="Test Request Code" /> */}
                </DataTable>

                <Paginator
                    first={(currentPage - 1) * rowsPerPage}
                    rows={rowsPerPage}
                    totalRecords={totalRecords}
                    rowsPerPageOptions={[5, 10, 15]}
                    onPageChange={handlePageChange}
                />
            </div>
            <Dialog
                visible={dialogVisible}
                style={{ width: '500px' }}
                header="Chi tiết yêu cầu xét nghiệm"
                modal
                onHide={hideDialog}
                footer={<div className="flex justify-content-end">
                    <GenericButton label="Đóng" icon="pi pi-times" outlined onClick={hideDialog} />
                </div>}
            >
                {selectedRow && (
                    <div className="grid">
                        <div className="col-12">
                            <div className="flex flex-column gap-3">
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Mã chỉ định:</span>
                                    <span>{selectedRow._id || 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Mã hệ thống ngoài:</span>
                                    <span>{selectedRow.id_external_system || 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Priority:</span>
                                    <span>{selectedRow.priority || 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Thời gian chỉ định:</span>
                                    <span>{selectedRow.request_date ? format(new Date(selectedRow.request_date), 'dd/MM/yy HH:mm:ss') : 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Trạng thái:</span>
                                    <span>{selectedRow.status || 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Họ tên bệnh nhân:</span>
                                    <span>{selectedRow.patient_infor?.patient_name || 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Mã bệnh nhân:</span>
                                    <span>{selectedRow.patient_infor?.patient_code || 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Số điện thoại:</span>
                                    <span>{selectedRow.patient_infor?.phone || 'N/A'}</span>
                                </div>
                                <div className="field">
                                    <label htmlFor="font-bold">Dịch vụ xét nghiệm</label>
                                    {renderTestListArray(selectedRow.test_request_test_list_array)}
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Ngày tạo:</span>
                                    <span>{selectedRow.createdAt ? format(new Date(selectedRow.createdAt), 'dd/MM/yy HH:mm:ss') : 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Người tạo:</span>
                                    <span>{selectedRow.createdBy && typeof (selectedRow.createdBy as unknown as { username: string }).username !== 'undefined' ? (selectedRow.createdBy as unknown as { username: string }).username : selectedRow.createdBy || 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Ngày cập nhật:</span>
                                    <span>{selectedRow.updatedAt ? format(new Date(selectedRow.updatedAt), 'dd/MM/yy HH:mm:ss') : 'N/A'}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span className="font-bold">Người cập nhật:</span>
                                    <span>{selectedRow.updatedBy && typeof (selectedRow.updatedBy as unknown as { username: string }).username !== 'undefined' ? (selectedRow.updatedBy as unknown as { username: string }).username : selectedRow.updatedBy || 'N/A'}</span>
                                </div>
                                {/* Add more fields as needed */}
                            </div>
                        </div>
                    </div>
                )}
            </Dialog>
        </div>
    );
};

export default AppointmentAssign;