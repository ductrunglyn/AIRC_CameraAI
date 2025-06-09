'use client';
import React, { useState, useEffect, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Paginator } from 'primereact/paginator';
import { Toast } from 'primereact/toast';
import axios from 'axios';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';

// Import styles
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import '../../../styles/layout/layout.scss';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface Camera {
    _id: string;
    camera_code: string;
    camera_name: string;
    ip_address: string;
    port: number;
    connection_string: string;
    location_id: string;
    resolution: string;
    fps: number;
    status: 'Active' | 'InActive';
    updated_at: string;
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    data: Camera[];
    success: boolean;
}

const CameraPage = () => {
    const [cameras, setCameras] = useState<Camera[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [formData, setFormData] = useState<Partial<Camera>>({});
    const [cameraToDelete, setCameraToDelete] = useState<Camera | null>(null);
    const [displayEditDialog, setDisplayEditDialog] = useState(false);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [searchKeywords, setSearchKeywords] = useState<Partial<Camera>>({});
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    const { t } = useTranslation();
    const toast = useRef<any>(null);

    const statusOptions = [
        { label: `${t('Active')}`, value: 'Active' },
        { label: `${t('Offline')}`, value: 'Offline' },
        { label: `${t('Maintenance')}`, value: 'Maintenance' },
        { label: `${t('Error')}`, value: 'Error' }
    ];

    useEffect(() => {
        fetchCameras(currentPage + 1, rowsPerPage);
    }, [currentPage, rowsPerPage]);

    const fetchCameras = async (page: number, limit: number, keywords?: Partial<Camera>) => {
        try {
            setLoading(true);
            let url = `${NEXT_PUBLIC_API_BASE_URL}/cameras?page=${page}&limit=${limit}`;
            if (keywords) {
                Object.entries(keywords).forEach(([key, value]) => {
                    if (value !== undefined && value !== '') {
                        url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
                    }
                });
            }
            const response = await axios.get<ApiResponse>(url);
            if (response.data.success) {
                setCameras(response.data.data);
                setTotalRecords(response.data.total);
            } else {
                throw new Error('Failed to fetch cameras');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to fetch cameras'),
                life: 3000
            });
            console.error('Error while fetching cameras:', error);
        } finally {
            setLoading(false);
        }
    };

    const onPageChange = (event: { page: number; rows: number }) => {
        setCurrentPage(event.page);
        setRowsPerPage(event.rows);
    };

    const onSearch = () => {
        setCurrentPage(0);
        fetchCameras(1, rowsPerPage, searchKeywords);
    };

    const getAll = () => {
        setCurrentPage(0);
        fetchCameras(1, rowsPerPage, {});
        setSortField(undefined);
        setSortOrder(undefined);
        setSearchKeywords({});
    };

    const openEditDialog = (camera?: Camera) => {
        if (camera) {
            setIsEditing(true);
            setFormData({ ...camera });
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

    const openDeleteDialog = (camera: Camera) => {
        setCameraToDelete(camera);
        setDisplayDeleteDialog(true);
    };

    const hideDeleteDialog = () => {
        setDisplayDeleteDialog(false);
        setCameraToDelete(null);
    };

    const saveCamera = async () => {
        try {
            if (formData._id) {
                // Update existing camera
                const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/cameras/${formData._id}`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Camera updated successfully'),
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to update camera');
                }
            } else {
                // Add new camera
                const response = await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/cameras`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Camera added successfully'),
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to add camera');
                }
            }
            hideEditDialog();
            fetchCameras(currentPage + 1, rowsPerPage);
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: formData._id ? `${t('Failed to update camera')}` : `${t('Failed to add camera')}`,
                life: 3000
            });
            console.error('Error while saving camera:', error);
        } finally {
            setFormData({});
        }
    };

    const deleteCamera = async () => {
        if (!cameraToDelete) return;

        try {
            const response = await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/cameras/${cameraToDelete._id}`);
            if (response.data.success) {
                toast.current.show({
                    severity: 'success',
                    summary: t('Success'),
                    detail: t('Camera deleted successfully'),
                    life: 3000
                });
                hideDeleteDialog();
                fetchCameras(currentPage + 1, rowsPerPage);
            } else {
                throw new Error('Failed to delete camera');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to delete camera'),
                life: 3000
            });
            console.error('Error while deleting camera:', error);
        } finally {
            setCameraToDelete(null);
        }
    };

    const renderFormDialog = () => {
        return (
            <Dialog header={isEditing ? `${t('Edit Camera')}` : `${t('Add Camera')}`} visible={displayEditDialog} style={{ width: '40vw' }} onHide={hideEditDialog}>
                <div className="grid p-fluid">
                    <div className="col-6">
                        <label>{t('Camera Code')}</label>
                        <InputText value={formData.camera_code || ''} onChange={(e) => setFormData({ ...formData, camera_code: e.target.value })} readOnly={isEditing} />
                    </div>
                    <div className="col-6">
                        <label>{t('Camera Name')}</label>
                        <InputText value={formData.camera_name || ''} onChange={(e) => setFormData({ ...formData, camera_name: e.target.value })} />
                    </div>
                    <div className="col-6">
                        <label>{t('IP Address')}</label>
                        <InputText value={formData.ip_address || ''} onChange={(e) => setFormData({ ...formData, ip_address: e.target.value })} />
                    </div>
                    <div className="col-6">
                        <label>{t('Port')}</label>
                        <InputText type="number" value={(formData.port ?? 0).toString()} onChange={(e) => setFormData({ ...formData, port: parseInt(e.target.value) })} />
                    </div>
                    <div className="col-6">
                        <label>{t('Connection String')}</label>
                        <InputText value={formData.connection_string || ''} onChange={(e) => setFormData({ ...formData, connection_string: e.target.value })} />
                    </div>
                    <div className="col-6">
                        <label>{t('Resolution')}</label>
                        <InputText value={formData.resolution || ''} onChange={(e) => setFormData({ ...formData, resolution: e.target.value })} />
                    </div>
                    <div className="col-6">
                        <label>{t('FPS')}</label>
                        <InputText type="number" value={(formData.fps ?? 0).toString()} onChange={(e) => setFormData({ ...formData, fps: parseInt(e.target.value) })} />
                    </div>
                    <div className="col-6">
                        <label>{t('Status')}</label>
                        <Dropdown value={formData.status || ''} options={statusOptions} onChange={(e) => setFormData({ ...formData, status: e.value })} placeholder={t('Select status')} />
                    </div>
                    <div className="col-12">
                        <label>{t('Location ID')}</label>
                        <InputText value={formData.location_id || ''} onChange={(e) => setFormData({ ...formData, location_id: e.target.value })} />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button label={t('Save')} icon="pi pi-check" onClick={saveCamera} className="p-button-success mr-2" />
                    <Button label={t('Cancel')} icon="pi pi-times" onClick={hideEditDialog} className="p-button-text" />
                </div>
            </Dialog>
        );
    };

    const renderDeleteDialog = () => {
        return (
            <Dialog
                header={t('Confirm Deletion')}
                visible={displayDeleteDialog}
                style={{ width: '450px' }}
                modal
                footer={
                    <div>
                        <Button label={t('Yes')} icon="pi pi-check" onClick={deleteCamera} className="p-button-danger" />
                        <Button
                            label={t('No')}
                            icon="pi pi-times"
                            onClick={() => {
                                setDisplayDeleteDialog(false);
                                setCameraToDelete(null);
                            }}
                            className="p-button-text"
                        />
                    </div>
                }
                onHide={() => {
                    setDisplayDeleteDialog(false);
                    setCameraToDelete(null);
                }}
            >
                <div className="flex align-items-center justify-content-center">
                    <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem', color: 'var(--yellow-700)' }} />
                    <span>{t('Are you sure you want to delete')} {cameraToDelete?.camera_code == undefined ? `${t('this camera')}` : `${t('camera')} ${cameraToDelete?.camera_code}`}?</span>
                </div>
            </Dialog>
        );
    };

    const formatDateTime = (dateTimeStr: string) => {
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            return 'Invalid DateTime format';
        }
    };

    const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement | HTMLDivElement | HTMLTextAreaElement>) => {
        if (e.key === 'Enter') {
            onSearch();
        }
    };

    return (
        <div className="main-layout">
            <Toast ref={toast} />
            <h1 className="text-2xl font-bold mb-4">{t('Camera Management')}</h1>
            {/* Search Section Card */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <div className="grid p-fluid">
                    <div className="col-4">
                        <label>{t('Camera Code')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.camera_code || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, camera_code: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('Camera Name')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.camera_name || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, camera_name: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('Location ID')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.location_id || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, location_id: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('IP Address')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.ip_address || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, ip_address: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('Port')}</label>
                        <InputText
                            type="number"
                            onKeyDown={handleEnterKey}
                            value={searchKeywords.port !== undefined ? searchKeywords.port.toString() : ''}
                            onChange={(e) => setSearchKeywords({ ...searchKeywords, port: e.target.value === '' ? undefined : parseInt(e.target.value) })}
                        />
                    </div>
                    <div className="col-4">
                        <label>{t('URL String')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.connection_string || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, connection_string: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('Resolution')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.resolution || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, resolution: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('FPS')}</label>
                        <InputText
                            type="number"
                            onKeyDown={handleEnterKey}
                            value={searchKeywords.fps !== undefined ? searchKeywords.fps.toString() : ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSearchKeywords({ ...searchKeywords, fps: val === '' ? undefined : parseInt(val) });
                            }}
                        />
                    </div>
                    <div className="col-4">
                        <label>{t('Status')}</label>
                        <Dropdown
                            onKeyDown={handleEnterKey}
                            value={searchKeywords.status || ''}
                            options={[{ label: `${t('All')}`, value: '' }, ...statusOptions]}
                            onChange={(e) => setSearchKeywords({ ...searchKeywords, status: e.value })}
                            placeholder={t('Select status')}
                        />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button
                        label={t('Add Camera')}
                        icon="pi pi-plus"
                        onClick={() => {
                            openEditDialog();
                        }}
                    />
                    <Button label={t('Clear Filters')} icon="pi pi-filter-slash" onClick={getAll} className="p-button-secondary mr-2 ml-auto" />
                    <Button label={t('Apply')} icon="pi pi-search" onClick={onSearch} className="p-button-success mr-2" />
                </div>
            </div>

            {/* Camera Data Table */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <DataTable
                    value={cameras}
                    loading={loading}
                    sortField={sortField}
                    sortOrder={sortOrder}
                    onSort={(e) => {
                        setSortField(e.sortField);
                        setSortOrder(e.sortOrder);
                    }}
                    paginator={false}
                    rows={rowsPerPage}
                    emptyMessage={t('Found no cameras')}
                    className="p-datatable-gridlines"
                >
                    <Column field="camera_code" header={t('Code')} sortable style={{ minWidth: '5rem' }} />
                    <Column field="camera_name" header={t('Name')} sortable style={{ minWidth: '15rem' }} />
                    <Column field="ip_address" header={t('IP Address')} style={{ minWidth: '5rem' }} />
                    <Column field="port" header={t('Port')} style={{ minWidth: '5rem' }} />
                    <Column field="connection_string" header={t('URL String')} style={{ minWidth: '10rem' }} />
                    <Column field="location_id" header={t('Location ID')} style={{ minWidth: '12rem' }} />
                    <Column field="resolution" header={t('Resolution')} style={{ minWidth: '7rem' }} />
                    <Column field="fps" header={t('FPS')} style={{ minWidth: '3rem' }} className="text-center" sortable />
                    <Column field="status" header={t('Status')} sortable style={{ minWidth: '5rem' }} />
                    <Column field="created_at" header={t('Created At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column field="updated_at" header={t('Updated At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column
                        header={t('Actions')}
                        body={(rowData: Camera) => (
                            <div className="flex justify-content-center align-items-center">
                                <Button icon="pi pi-pencil" onClick={() => openEditDialog(rowData)} text rounded className="mr-2" />
                                <Button icon="pi pi-trash" onClick={() => openDeleteDialog(rowData)} text rounded severity="danger" />
                            </div>
                        )}
                        style={{ minWidth: '8rem' }}
                        headerClassName="center-datatable-header"
                    />
                </DataTable>
                <Paginator
                    first={currentPage * rowsPerPage}
                    rows={rowsPerPage}
                    totalRecords={totalRecords}
                    rowsPerPageOptions={[5, 10, 20, 50]}
                    onPageChange={onPageChange}
                    className="mt-3"
                    template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                    currentPageReportTemplate={`{first} - {last} ${t('of')} {totalRecords} ${t('camera(s)')}`}
                />
            </div>

            {/* Dialogs */}
            {renderFormDialog()}
            {renderDeleteDialog()}
        </div>
    );
};

export default CameraPage;
