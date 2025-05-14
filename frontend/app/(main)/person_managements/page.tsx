"use client";
import React, { useState, useEffect, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Toast } from 'primereact/toast';
import { Tag } from 'primereact/tag';
import { Card } from 'primereact/card';
import axios from 'axios';
import { format } from 'date-fns';

// PrimeReact styles (these might be imported globally elsewhere)
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface Person {
    _id: string;
    person_id: string;
    full_name: string;
    birth_date: string;
    email: string;
    phone_number: string;
    address: string;
    position: string;
    lastest_img_version: number;
    created_at: string;
    updated_at: string;
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    pages: number;
    data: Person[];
    success: boolean;
}

const PersonManagements = () => {
    const [persons, setPersons] = useState<Person[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [globalFilter, setGlobalFilter] = useState<string>('');
    const [filters, setFilters] = useState({
        full_name: '',
        position: '',
        email: '',
        address: ''
    });
    const toast = useRef<any>(null);
    const dt = useRef<any>(null);

    useEffect(() => {
        fetchPersons();
    }, []);

    const fetchPersons = async () => {
        try {
            setLoading(true);
            const response = await axios.get<ApiResponse>(`${NEXT_PUBLIC_API_BASE_URL}/persons`);

            if (response.data.success) {
                setPersons(response.data.data);
                setTotalRecords(response.data.total);
            } else {
                throw new Error('Không thể tải dữ liệu người dùng');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Không thể tải danh sách người dùng',
                life: 3000
            });
            console.error('Lỗi khi tải dữ liệu người dùng:', error);
        } finally {
            setLoading(false);
        }
    };

    const onPageChange = (event: { first: number, rows: number }) => {
        setCurrentPage(Math.floor(event.first / event.rows));
        setRowsPerPage(event.rows);
    };

    const formatDate = (dateString: string) => {
        try {
            return format(new Date(dateString), 'dd/MM/yyyy');
        } catch (error) {
            return 'Ngày không hợp lệ';
        }
    };

    const formatDateTime = (dateTimeStr: string) => {
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            return 'Ngày không hợp lệ';
        }
    };

    // Filter the data client-side
    const filterData = () => {
        if (!globalFilter && !filters.full_name && !filters.position && !filters.email && !filters.address) {
            return persons;
        }

        return persons.filter(person => {
            const matchesGlobal = !globalFilter ||
                Object.values(person).some(value =>
                    String(value).toLowerCase().includes(globalFilter.toLowerCase())
                );

            const matchesFullName = !filters.full_name ||
                person.full_name.toLowerCase().includes(filters.full_name.toLowerCase());

            const matchesPosition = !filters.position ||
                person.position.toLowerCase().includes(filters.position.toLowerCase());

            const matchesEmail = !filters.email ||
                person.email.toLowerCase().includes(filters.email.toLowerCase());

            const matchesAddress = !filters.address ||
                person.address.toLowerCase().includes(filters.address.toLowerCase());

            return matchesGlobal && matchesFullName && matchesPosition && matchesEmail && matchesAddress;
        });
    };

    const handleFilterChange = (field: keyof typeof filters, value: string) => {
        setFilters(prev => ({
            ...prev,
            [field]: value
        }));
    };

    const clearFilters = () => {
        setFilters({
            full_name: '',
            position: '',
            email: '',
            address: ''
        });
        setGlobalFilter('');
    };

    const positionBodyTemplate = (rowData: Person) => {
        const getSeverity = (position: string) => {
            switch (position.toLowerCase()) {
                case 'manager':
                    return 'success';
                case 'leader':
                    return 'info';
                case 'intern':
                    return 'warning';
                case 'unknown':
                    return 'danger';
                default:
                    return null;
            }
        };

        return <Tag value={rowData.position} severity={getSeverity(rowData.position)} />;
    };

    const imageVersionBodyTemplate = (rowData: Person) => {
        return rowData.lastest_img_version > 0 ?
            <Tag severity="success" value={rowData.lastest_img_version.toString()} /> :
            <Tag severity="warning" value="Không có" />;
    };

    const filteredData = filterData();

    const renderHeader = () => {
        return (
            <div className="flex flex-column md:flex-row md:justify-content-between md:align-items-center">
                <h5 className="m-0">Quản Lý Người Dùng</h5>
                <span className="block mt-2 md:mt-0 p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText
                        type="search"
                        placeholder="Tìm kiếm..."
                        value={globalFilter}
                        onChange={(e) => setGlobalFilter(e.target.value)}
                    />
                </span>
            </div>
        );
    };

    const header = renderHeader();

    return (

        <div className='main-layout'>
            <div className="grid">
                <Toast ref={toast} />

                <div className="col-12">
                    <Card title="Bộ Lọc" className="mb-4">
                        <div className="grid">
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="full_name">Họ Tên</label>
                                    <InputText
                                        id="full_name"
                                        value={filters.full_name}
                                        onChange={(e) => handleFilterChange('full_name', e.target.value)}
                                        className="w-full"
                                    />
                                </div>
                            </div>
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="position">Chức Vụ</label>
                                    <InputText
                                        id="position"
                                        value={filters.position}
                                        onChange={(e) => handleFilterChange('position', e.target.value)}
                                        className="w-full"
                                    />
                                </div>
                            </div>
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="email">Email</label>
                                    <InputText
                                        id="email"
                                        value={filters.email}
                                        onChange={(e) => handleFilterChange('email', e.target.value)}
                                        className="w-full"
                                    />
                                </div>
                            </div>
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="address">Địa Chỉ</label>
                                    <InputText
                                        id="address"
                                        value={filters.address}
                                        onChange={(e) => handleFilterChange('address', e.target.value)}
                                        className="w-full"
                                    />
                                </div>
                            </div>
                            <div className="col-12 flex justify-content-end">
                                <Button
                                    label="Xóa Bộ Lọc"
                                    icon="pi pi-filter-slash"
                                    className="p-button-outlined"
                                    onClick={clearFilters}
                                />
                            </div>
                        </div>
                    </Card>
                </div>

                <div className="col-12">
                    <Card>
                        <DataTable
                            ref={dt}
                            value={filteredData}
                            paginator
                            rows={rowsPerPage}
                            totalRecords={filteredData.length}
                            rowsPerPageOptions={[5, 10, 25, 50]}
                            className="p-datatable-gridlines"
                            header={header}
                            emptyMessage="Không tìm thấy dữ liệu"
                            loading={loading}
                            stripedRows
                            responsiveLayout="scroll"
                            dataKey="_id"
                            first={currentPage * rowsPerPage}
                            onPage={onPageChange}
                        >
                            <Column field="person_id" header="Mã Người Dùng" sortable style={{ minWidth: '10rem' }} />
                            <Column field="full_name" header="Họ Tên" sortable style={{ minWidth: '14rem' }} />
                            <Column
                                field="birth_date"
                                header="Ngày Sinh"
                                sortable
                                style={{ minWidth: '10rem' }}
                                body={(rowData) => formatDate(rowData.birth_date)}
                            />
                            <Column field="email" header="Email" sortable style={{ minWidth: '14rem' }} />
                            <Column field="phone_number" header="Số Điện Thoại" style={{ minWidth: '10rem' }} />
                            <Column field="address" header="Địa Chỉ" style={{ minWidth: '14rem' }} />
                            <Column
                                field="position"
                                header="Chức Vụ"
                                sortable
                                style={{ minWidth: '10rem' }}
                                body={positionBodyTemplate}
                            />
                            <Column
                                field="lastest_img_version"
                                header="Phiên Bản Ảnh"
                                sortable
                                style={{ minWidth: '10rem' }}
                                body={imageVersionBodyTemplate}
                            />
                            <Column
                                field="created_at"
                                header="Ngày Tạo"
                                sortable
                                style={{ minWidth: '12rem' }}
                                body={(rowData) => formatDateTime(rowData.created_at)}
                            />
                        </DataTable>
                    </Card>
                </div>
            </div>
        </div>

    );
};

export default PersonManagements;
