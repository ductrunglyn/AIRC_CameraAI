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
import { InputTextarea } from 'primereact/inputtextarea';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';

// Import styles
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import '../../../styles/layout/layout.scss';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface Behavior {
    _id: string;
    behavior_code: string;
    behavior_name: string;
    description: string;
    created_at: string;
    updated_at: string;
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    data: Behavior[];
    success: boolean;
}

const BehaviorPage = () => {
    const [behaviors, setBehaviors] = useState<Behavior[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [formData, setFormData] = useState<Partial<Behavior>>({});
    const [behaviorToDelete, setBehaviorToDelete] = useState<Behavior | null>(null);
    const [displayEditDialog, setDisplayEditDialog] = useState(false);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [searchKeywords, setSearchKeywords] = useState<Partial<Behavior>>({});
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    const { t } = useTranslation();
    const toast = useRef<any>(null);

    useEffect(() => {
        fetchBehaviors(currentPage + 1, rowsPerPage);
    }, [currentPage, rowsPerPage]);

    const fetchBehaviors = async (page: number, limit: number, keywords?: Partial<Behavior>) => {
        try {
            setLoading(true);
            let url = `${NEXT_PUBLIC_API_BASE_URL}/behaviors?page=${page}&limit=${limit}`;
            if (keywords) {
                Object.entries(keywords).forEach(([key, value]) => {
                    if (value !== undefined && value !== '') {
                        url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
                    }
                });
            }
            const response = await axios.get<ApiResponse>(url);
            if (response.data.success) {
                setBehaviors(response.data.data);
                setTotalRecords(response.data.total);
            } else {
                throw new Error('Failed to fetch Behaviors');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to fetch Behaviors'),
                life: 3000
            });
            console.error('Error while fetching behaviors:', error);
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
        fetchBehaviors(1, rowsPerPage, searchKeywords);
    };

    const getAll = () => {
        setCurrentPage(0);
        fetchBehaviors(1, rowsPerPage, {});
        setSortField(undefined);
        setSortOrder(undefined);
        setSearchKeywords({});
    };

    const openEditDialog = (behavior?: Behavior) => {
        if (behavior) {
            setIsEditing(true);
            setFormData({ ...behavior });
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

    const openDeleteDialog = (behavior: Behavior) => {
        setBehaviorToDelete(behavior);
        setDisplayDeleteDialog(true);
    };

    const hideDeleteDialog = () => {
        setDisplayDeleteDialog(false);
        setBehaviorToDelete(null);
    };

    const saveBehavior = async () => {
        try {
            if (formData._id) {
                // Update existing behavior
                const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/behaviors/${formData._id}`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Behavior updated successfully'),
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to update behavior');
                }
            } else {
                // Add new behavior
                const response = await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/behaviors`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Behavior added successfully'),
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to add behavior');
                }
            }
            hideEditDialog();
            fetchBehaviors(currentPage + 1, rowsPerPage);
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: formData._id ? `${t('Failed to update behavior')}` : `${t('Failed to add behavior')}`,
                life: 3000
            });
            console.error('Error while saving behavior:', error);
        } finally {
            setFormData({});
        }
    };

    const deleteBehavior = async () => {
        if (!behaviorToDelete) return;

        try {
            const response = await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/behaviors/${behaviorToDelete._id}`);
            if (response.data.success) {
                toast.current.show({
                    severity: 'success',
                    summary: t('Success'),
                    detail: t('Behavior deleted successfully'),
                    life: 3000
                });
                hideDeleteDialog();
                fetchBehaviors(currentPage + 1, rowsPerPage);
            } else {
                throw new Error('Failed to delete behavior');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to delete behavior'),
                life: 3000
            });
            console.error('Error while deleting behavior:', error);
        } finally {
            setBehaviorToDelete(null);
        }
    };

    const renderFormDialog = () => {
        return (
            <Dialog header={isEditing ? `${t('Edit Behavior')}` : `${t('Add Behavior')}`} visible={displayEditDialog} style={{ width: '40vw' }} onHide={hideEditDialog}>
                <div className="grid p-fluid">
                    <div className="col-6">
                        <label>{t('Behavior Code')}</label>
                        <InputText value={formData.behavior_code || ''} onChange={(e) => setFormData({ ...formData, behavior_code: e.target.value })} readOnly={isEditing} />
                    </div>
                    <div className="col-6">
                        <label>{t('Behavior Name')}</label>
                        <InputText value={formData.behavior_name || ''} onChange={(e) => setFormData({ ...formData, behavior_name: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Description')}</label>
                        <InputTextarea value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} autoResize />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button label={t('Save')} icon="pi pi-check" onClick={saveBehavior} className="p-button-success mr-2" />
                    <Button label={t('Cancel')} icon="pi pi-times" onClick={hideEditDialog} className="p-button-text" />
                </div>
            </Dialog>
        );
    };

    const formatDateTime = (dateTimeStr: string) => {
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            return `${t('Invalid DateTime format')}`;
        }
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
                        <Button label={t('Yes')} icon="pi pi-check" onClick={deleteBehavior} className="p-button-danger" />
                        <Button
                            label={t('No')}
                            icon="pi pi-times"
                            onClick={() => {
                                setDisplayDeleteDialog(false);
                                setBehaviorToDelete(null);
                            }}
                            className="p-button-text"
                        />
                    </div>
                }
                onHide={() => {
                    setDisplayDeleteDialog(false);
                    setBehaviorToDelete(null);
                }}
            >
                <div className="flex align-items-center justify-content-center">
                    <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem', color: 'var(--yellow-700)' }} />
                    <span>{t('Are you sure you want to delete')} {behaviorToDelete?.behavior_code == undefined ? `${t('this behavior')}` : `${('behavior')} ${behaviorToDelete?.behavior_code}`}?</span>
                </div>
            </Dialog>
        );
    };

    const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement | HTMLDivElement | HTMLTextAreaElement>) => {
        if (e.key === 'Enter') {
            onSearch();
        }
    };

    return (
        <div className="main-layout">
            <Toast ref={toast} />
            <h1 className="text-2xl font-bold mb-4">{t('Behaviors')}</h1>
            {/* Search Section Card */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <div className="grid p-fluid">
                    <div className="col-6">
                        <label>{t('Behavior Code')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.behavior_code || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, behavior_code: e.target.value })} />
                    </div>
                    <div className="col-6">
                        <label>{t('Behavior Name')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.behavior_name || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, behavior_name: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Description')}</label>
                        <InputTextarea onKeyDown={handleEnterKey} value={searchKeywords.description || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, description: e.target.value })} autoResize />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button
                        label={t('Add Behavior')}
                        icon="pi pi-plus"
                        onClick={() => {
                            openEditDialog();
                        }}
                    />
                    <Button label={t('Clear Filters')} icon="pi pi-filter-slash" onClick={getAll} className="p-button-secondary mr-2 ml-auto" />
                    <Button label={t('Apply')} icon="pi pi-search" onClick={onSearch} className="p-button-success mr-2" />
                </div>
            </div>

            {/* Behavior Data Table */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <DataTable
                    value={behaviors}
                    loading={loading}
                    paginator={false}
                    rows={rowsPerPage}
                    sortField={sortField}
                    sortOrder={sortOrder}
                    onSort={(e) => {
                        setSortField(e.sortField);
                        setSortOrder(e.sortOrder);
                    }}
                    className="p-datatable-gridlines"
                    dataKey="behavior_code"
                    emptyMessage={t('No Behaviors found')}
                >
                    <Column field="behavior_code" header={t('Code')} sortable style={{ minWidth: '5rem' }} />
                    <Column field="behavior_name" header={t('Name')} sortable style={{ minWidth: '10rem' }} />
                    <Column field="description" header={t('Description')} style={{ minWidth: '30rem' }} />
                    <Column field="created_at" header={t('Created At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column field="updated_at" header={t('Updated At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column
                        header={t('Actions')}
                        body={(rowData: Behavior) => (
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
                    currentPageReportTemplate={`{first} - {last} ${t('of')} {totalRecords} ${t('behavior(s)')}`}
                />
            </div>

            {/* Dialogs */}
            {renderFormDialog()}
            {renderDeleteDialog()}
        </div>
    );
};

export default BehaviorPage;
