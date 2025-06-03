'use client';
import React, { useState, useEffect, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { Dialog } from 'primereact/dialog';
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
    person_code: string;
    full_name: string;
    birth_date: string;
    gender: string;
    position_id: string;
    phone_number: string;
    email: string;
    address: string;
    latest_image_version: number;
    created_at: string;
    updated_at: string;
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    data: Person[];
    success: boolean;
}

const PersonManagements = () => {
    const [people, setPeople] = useState<Person[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);

    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [formData, setFormData] = useState<Partial<Person>>({});
    const [personToDelete, setPersonToDelete] = useState<Person | null>(null);
    const [displayEditDialog, setDisplayEditDialog] = useState(false);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);

    const [globalFilter, setGlobalFilter] = useState<string>('');
    const [filters, setFilters] = useState({
        full_name: '',
        person_code: '',
        birth_date: '',
        gender: '',
        phone_number: '',
        position_id: '',
        email: '',
        address: ''
    });
    const toast = useRef<any>(null);
    const dt = useRef<any>(null);

    useEffect(() => {
        fetchPeople(currentPage + 1, rowsPerPage);
    }, []);

    const fetchPeople = async (page: number, limit: number) => {
        try {
            setLoading(true);
            const response = await axios.get<ApiResponse>(`${NEXT_PUBLIC_API_BASE_URL}/people?page=${page}&limit=${limit}`);

            if (response.data.success) {
                setPeople(response.data.data);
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

    const onPageChange = (event: { page: number; rows: number }) => {
        // setCurrentPage(Math.floor(event.first / event.rows));
        setCurrentPage(event.page);
        setRowsPerPage(event.rows);
    };

    const openEditDialog = (person?: Person) => {
        if (person) {
            setIsEditing(true);
            setFormData({ ...person });
        } else {
            setIsEditing(false);
            setFormData({});
        }
        setDisplayEditDialog(true);
    };

    const hideEditDialog = () => {
        setDisplayEditDialog(false);
        setFormData({});
    };

    const openDeleteDialog = (person: Person) => {
        setPersonToDelete(person);
        setDisplayDeleteDialog(true);
    };

    const hideDeleteDialog = () => {
        setDisplayDeleteDialog(false);
        setPersonToDelete(null);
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
        if (!globalFilter && !filters.full_name && !filters.position_id && !filters.email && !filters.address) {
            return people;
        }

        return people.filter((person) => {
            const matchesGlobal = !globalFilter || Object.values(person).some((value) => String(value).toLowerCase().includes(globalFilter.toLowerCase()));

            const matchesFullName = !filters.full_name || person.full_name.toLowerCase().includes(filters.full_name.toLowerCase());

            const matchesPosition = !filters.position_id || person.position_id.toLowerCase().includes(filters.position_id.toLowerCase());

            const matchesEmail = !filters.email || person.email.toLowerCase().includes(filters.email.toLowerCase());

            const matchesAddress = !filters.address || person.address.toLowerCase().includes(filters.address.toLowerCase());

            return matchesGlobal && matchesFullName && matchesPosition && matchesEmail && matchesAddress;
        });
    };

    const handleFilterChange = (field: keyof typeof filters, value: string) => {
        setFilters((prev) => ({
            ...prev,
            [field]: value
        }));
    };

    const clearFilters = () => {
        setFilters({
            person_code: '',
            full_name: '',
            birth_date: '',
            gender: '',
            phone_number: '',
            position_id: '',
            email: '',
            address: ''
        });
        setGlobalFilter('');
    };

    const positionBodyTemplate = (rowData: Person) => {
        const getSeverity = (position_id?: string) => {
            if (!position_id) return null;
            switch (position_id.toLowerCase()) {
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

        return <Tag value={rowData.position_id} severity={getSeverity(rowData.position_id)} />;
    };

    const imageVersionBodyTemplate = (rowData: Person) => {
        return rowData.latest_image_version > 0 ? <Tag severity="success" value={rowData.latest_image_version.toString()} /> : <Tag severity="warning" value="Không có" />;
    };

    const filteredData = filterData();

    const renderHeader = () => {
        return (
            <div className="flex flex-column md:flex-row md:justify-content-between md:align-items-center">
                <h5 className="m-0">Quản Lý Người Dùng</h5>
                <span className="block mt-2 md:mt-0 p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText type="search" placeholder="Tìm kiếm..." value={globalFilter} onChange={(e) => setGlobalFilter(e.target.value)} />
                </span>
            </div>
        );
    };

    const header = renderHeader();

    const savePerson = async () => {
        try {
            if (formData._id) {
                // Update existing person
                const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/persons/${formData._id}`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: 'Success',
                        detail: 'Person updated successfully',
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to update person');
                }
            } else {
                // Add new person
                const response = await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/persons`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: 'Success',
                        detail: 'Person added successfully',
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to add person');
                }
            }
            hideEditDialog();
            fetchPeople(currentPage + 1, rowsPerPage);
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: 'Error',
                detail: formData._id ? 'Failed to update person' : 'Failed to add person',
                life: 3000
            });
            console.error('Error while saving person:', error);
        } finally {
            setFormData({});
        }
    };

    const deletePerson = async () => {
        if (!personToDelete) return;

        try {
            const response = await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/persons/${personToDelete._id}`);
            if (response.data.success) {
                toast.current.show({
                    severity: 'success',
                    summary: 'Success',
                    detail: 'Person deleted successfully',
                    life: 3000
                });
                hideDeleteDialog();
                fetchPeople(currentPage + 1, rowsPerPage);
            } else {
                throw new Error('Failed to delete person');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: 'Error',
                detail: 'Failed to delete person',
                life: 3000
            });
            console.error('Error while deleting person:', error);
        } finally {
            setPersonToDelete(null);
        }
    };

    const renderFormDialog = () => {
        return (
            <Dialog header={isEditing ? 'Edit person' : 'Add person'} visible={displayEditDialog} style={{ width: '40vw' }} onHide={hideEditDialog}>
                <div className="grid p-fluid">
                    <span className="col-4">
                        <label>Code</label>
                        <InputText value={formData.person_code || ''} onChange={(e) => setFormData({ ...formData, person_code: e.target.value })} readOnly={isEditing} />
                    </span>
                    <div className="col-8">
                        <label>Full Name</label>
                        <InputText value={formData.full_name || ''} onChange={(e) => setFormData({ ...formData, full_name: e.target.value })} />
                    </div>
                    <div className="col-5">
                        <label>Gender</label>
                        <Dropdown
                            value={formData.gender || ''}
                            options={[
                                { label: 'Male', value: 'Male' },
                                { label: 'Female', value: 'Female' },
                                { label: 'Other', value: 'Other' }
                            ]}
                            onChange={(e) => setFormData({ ...formData, gender: e.value })}
                            placeholder="Select Gender"
                        />
                    </div>
                    <div className="col-7">
                        <label>Birthdate</label>
                        <Calendar
                            value={formData.birth_date ? new Date(formData.birth_date) : null}
                            onChange={(e) => setFormData({ ...formData, birth_date: e.value ? (e.value as Date).toISOString() : '' })}
                            dateFormat="dd/mm/yy"
                            showIcon
                            showButtonBar
                            placeholder="Select Birthdate"
                            required
                        />
                    </div>
                    <div className="col-12">
                        <label>Email</label>
                        <InputText value={formData.email || ''} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>Phone Number</label>
                        <InputText value={formData.phone_number || ''} onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>Address</label>
                        <InputText value={formData.address || ''} onChange={(e) => setFormData({ ...formData, address: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>Position ID</label>
                        <InputText value={formData.position_id || ''} onChange={(e) => setFormData({ ...formData, position_id: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>Latest Image Version</label>
                        <InputText type="number" value={(formData.latest_image_version ?? 0).toString()} onChange={(e) => setFormData({ ...formData, latest_image_version: parseInt(e.target.value) })} readOnly />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button label="Save" icon="pi pi-check" onClick={savePerson} className="p-button-success mr-2" />
                    <Button label="Cancel" icon="pi pi-times" onClick={hideEditDialog} className="p-button-text" />
                </div>
            </Dialog>
        );
    };

    const renderDeleteDialog = () => {
        return (
            <Dialog
                header="Confirm Deletion"
                visible={displayDeleteDialog}
                style={{ width: '450px' }}
                modal
                footer={
                    <div>
                        <Button label="Yes" icon="pi pi-check" onClick={deletePerson} className="p-button-danger" />
                        <Button
                            label="No"
                            icon="pi pi-times"
                            onClick={() => {
                                setDisplayDeleteDialog(false);
                                setPersonToDelete(null);
                            }}
                            className="p-button-text"
                        />
                    </div>
                }
                onHide={() => {
                    setDisplayDeleteDialog(false);
                    setPersonToDelete(null);
                }}
            >
                <div className="flex align-items-center justify-content-center">
                    <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem', color: 'var(--yellow-700)' }} />
                    <span>Are you sure you want to delete {personToDelete?.person_code == undefined ? 'this Person' : `Person ${personToDelete?.person_code}`}?</span>
                </div>
            </Dialog>
        );
    };

    return (
        <div className="main-layout">
            <div className="grid">
                <Toast ref={toast} />

                <div className="col-12">
                    <Card title="Bộ Lọc" className="mb-4">
                        <div className="grid p-fluid">
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="full_name">Họ Tên</label>
                                    <InputText id="full_name" value={filters.full_name} onChange={(e) => handleFilterChange('full_name', e.target.value)} className="w-full" />
                                </div>
                            </div>
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="position_id">Chức Vụ</label>
                                    <InputText id="position_id" value={filters.position_id} onChange={(e) => handleFilterChange('position_id', e.target.value)} className="w-full" />
                                </div>
                            </div>
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="email">Email</label>
                                    <InputText id="email" value={filters.email} onChange={(e) => handleFilterChange('email', e.target.value)} className="w-full" />
                                </div>
                            </div>
                            <div className="col-12 md:col-3">
                                <div className="field">
                                    <label htmlFor="address">Địa Chỉ</label>
                                    <InputText id="address" value={filters.address} onChange={(e) => handleFilterChange('address', e.target.value)} className="w-full" />
                                </div>
                            </div>
                        </div>
                        <div className="flex justify-content-end mt-3">
                            <Button
                                label="Add Personnel"
                                icon="pi pi-plus"
                                onClick={() => {
                                    openEditDialog();
                                }}
                            />
                            <Button label="Clear Filters" icon="pi pi-filter-slash" className="p-button-outlined ml-auto mr-2" onClick={clearFilters} />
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
                            dataKey="_id"
                            first={currentPage * rowsPerPage}
                        >
                            <Column field="person_code" header="Mã Người Dùng" sortable style={{ minWidth: '5rem' }} />
                            <Column field="full_name" header="Họ Tên" sortable style={{ minWidth: '14rem' }} />
                            <Column field="gender" header="Giới Tính" sortable style={{ minWidth: '5rem' }} />
                            <Column field="birth_date" header="Ngày Sinh" sortable style={{ minWidth: '8rem' }} body={(rowData) => formatDate(rowData.birth_date)} />
                            <Column field="email" header="Email" sortable style={{ minWidth: '14rem' }} />
                            <Column field="phone_number" header="Số Điện Thoại" style={{ minWidth: '10rem' }} />
                            <Column field="address" header="Địa Chỉ" style={{ minWidth: '14rem' }} />
                            <Column field="position_id" header="Chức Vụ" sortable style={{ minWidth: '10rem' }} body={positionBodyTemplate} />
                            <Column field="latest_image_version" header="Phiên Bản Ảnh" sortable style={{ minWidth: '5rem' }} className="text-center" body={imageVersionBodyTemplate} />
                            <Column field="created_at" header="Ngày Tạo" sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                            <Column field="updated_at" header="Ngày Cập Nhật" sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                            <Column
                                header="Actions"
                                body={(rowData: Person) => (
                                    <>
                                        <Button icon="pi pi-pencil" onClick={() => openEditDialog(rowData)} text rounded className="mr-2" />
                                        <Button icon="pi pi-trash" onClick={() => openDeleteDialog(rowData)} text rounded severity="danger" />
                                    </>
                                )}
                                style={{ minWidth: '3rem' }}
                            />
                        </DataTable>
                    </Card>
                </div>
            </div>

            {/* Dialogs */}
            {renderFormDialog()}
            {renderDeleteDialog()}
        </div>
    );
};

export default PersonManagements;
