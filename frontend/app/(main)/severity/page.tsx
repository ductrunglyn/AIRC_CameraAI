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

interface Severity {
    _id: string;
    severity_code: string;
    severity_name: string;
    level: number;
    description: string;
    created_at: string;
    updated_at: string;
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    data: Severity[];
    success: boolean;
}

const SeverityPage = () => {
    const [severities, setSeveritys] = useState<Severity[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [formData, setFormData] = useState<Partial<Severity>>({});
    const [severityToDelete, setSeverityToDelete] = useState<Severity | null>(null);
    const [displayEditDialog, setDisplayEditDialog] = useState(false);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [searchKeywords, setSearchKeywords] = useState<Partial<Severity>>({});
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    const toast = useRef<any>(null);
    const { t } = useTranslation();

    useEffect(() => {
        fetchSeveritys(currentPage + 1, rowsPerPage);
    }, [currentPage, rowsPerPage]);

    const fetchSeveritys = async (page: number, limit: number, keywords?: Partial<Severity>) => {
        try {
            setLoading(true);
            let url = `${NEXT_PUBLIC_API_BASE_URL}/severities?page=${page}&limit=${limit}`;
            if (keywords) {
                Object.entries(keywords).forEach(([key, value]) => {
                    if (value !== undefined && value !== '') {
                        url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
                    }
                });
            }
            const response = await axios.get<ApiResponse>(url);
            if (response.data.success) {
                setSeveritys(response.data.data);
                setTotalRecords(response.data.total);
            } else {
                throw new Error('Failed to fetch severities');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to fetch severities'),
                life: 3000
            });
            console.error('Error while fetching severities:', error);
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
        fetchSeveritys(1, rowsPerPage, searchKeywords);
    };

    const getAll = () => {
        setCurrentPage(0);
        fetchSeveritys(1, rowsPerPage, {});
        setSortField(undefined);
        setSortOrder(undefined);
        setSearchKeywords({});
    };

    const openEditDialog = (severity?: Severity) => {
        if (severity) {
            setIsEditing(true);
            setFormData({ ...severity });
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

    const openDeleteDialog = (severity: Severity) => {
        setSeverityToDelete(severity);
        setDisplayDeleteDialog(true);
    };

    const hideDeleteDialog = () => {
        setDisplayDeleteDialog(false);
        setSeverityToDelete(null);
    };

    const saveSeverity = async () => {
        try {
            if (formData._id) {
                // Update existing severity
                const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/severities/${formData._id}`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Severity updated successfully'),
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to update severity');
                }
            } else {
                // Add new severity
                const response = await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/severities`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Severity added successfully'),
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to add severity');
                }
            }
            hideEditDialog();
            fetchSeveritys(currentPage + 1, rowsPerPage);
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: formData._id ? 'Failed to update severity' : 'Failed to add severity',
                life: 3000
            });
            console.error('Error while saving severity:', error);
        } finally {
            setFormData({});
        }
    };

    const deleteSeverity = async () => {
        if (!severityToDelete) return;

        try {
            const response = await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/severities/${severityToDelete._id}`);
            if (response.data.success) {
                toast.current.show({
                    severity: 'success',
                    summary: t('Success'),
                    detail: t('Severity deleted successfully'),
                    life: 3000
                });
                hideDeleteDialog();
                fetchSeveritys(currentPage + 1, rowsPerPage);
            } else {
                throw new Error('Failed to delete severity');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to delete severity'),
                life: 3000
            });
            console.error('Error while deleting severity:', error);
        } finally {
            setSeverityToDelete(null);
        }
    };

    const renderFormDialog = () => {
        return (
            <Dialog header={isEditing ? `${t('Edit severity')}` : `${t('Add severity')}`} visible={displayEditDialog} style={{ width: '40vw' }} onHide={hideEditDialog}>
                <div className="grid p-fluid">
                    <span className="col-4">
                        <label>{t('Code')}</label>
                        <InputText value={formData.severity_code || ''} onChange={(e) => setFormData({ ...formData, severity_code: e.target.value })} readOnly={isEditing} />
                    </span>
                    <div className="col-4">
                        <label>{t('Name')}</label>
                        <InputText value={formData.severity_name || ''} onChange={(e) => setFormData({ ...formData, severity_name: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('Level')}</label>
                        <InputText type="number" value={(formData.level ?? 0).toString()} onChange={(e) => setFormData({ ...formData, level: parseInt(e.target.value) })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Description')}</label>
                        <InputTextarea value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} autoResize />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button label={t('Save')} icon="pi pi-check" onClick={saveSeverity} className="p-button-success mr-2" />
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
                        <Button label={t('Yes')} icon="pi pi-check" onClick={deleteSeverity} className="p-button-danger" />
                        <Button
                            label={t('No')}
                            icon="pi pi-times"
                            onClick={() => {
                                setDisplayDeleteDialog(false);
                                setSeverityToDelete(null);
                            }}
                            className="p-button-text"
                        />
                    </div>
                }
                onHide={() => {
                    setDisplayDeleteDialog(false);
                    setSeverityToDelete(null);
                }}
            >
                <div className="flex align-items-center justify-content-center">
                    <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem', color: 'var(--yellow-700)' }} />
                    <span>{t('Are you sure you want to delete')} {severityToDelete?.severity_code == undefined ? `${t('this severity')}` : `${t('severity')} ${severityToDelete?.severity_code}`}?</span>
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
            <h1 className="text-2xl font-bold mb-4">{t('Severities')}</h1>
            {/* Search Section Card */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <div className="grid p-fluid">
                    <div className="col-4">
                        <label>{t('Severity Code')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.severity_code || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, severity_code: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('Severity Name')}</label>
                        <InputText onKeyDown={handleEnterKey} value={searchKeywords.severity_name || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, severity_name: e.target.value })} />
                    </div>
                    <div className="col-4">
                        <label>{t('Level')}</label>
                        <InputText
                            type="number"
                            onKeyDown={handleEnterKey}
                            value={searchKeywords.level !== undefined ? searchKeywords.level.toString() : ''}
                            onChange={(e) => setSearchKeywords({ ...searchKeywords, level: e.target.value === '' ? undefined : parseInt(e.target.value) })}
                        />
                    </div>
                    <div className="col-12">
                        <label>{t('Description')}</label>
                        <InputTextarea onKeyDown={handleEnterKey} value={searchKeywords.description || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, description: e.target.value })} autoResize />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button
                        label={t('Add Severity')}
                        icon="pi pi-plus"
                        onClick={() => {
                            openEditDialog();
                        }}
                    />
                    <Button label={t('Clear Filters')} icon="pi pi-filter-slash" onClick={getAll} className="p-button-secondary mr-2 ml-auto" />
                    <Button label={t('Apply')} icon="pi pi-search" onClick={onSearch} className="p-button-success mr-2" />
                </div>
            </div>

            {/* Severity Data Table */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <DataTable
                    className="p-datatable-gridlines"
                    value={severities}
                    loading={loading}
                    sortField={sortField}
                    sortOrder={sortOrder}
                    onSort={(e) => {
                        setSortField(e.sortField);
                        setSortOrder(e.sortOrder);
                    }}
                    paginator={false}
                    rows={rowsPerPage}
                    stripedRows
                >
                    <Column field="severity_code" header={t('Code')} sortable style={{ minWidth: '5rem' }} />
                    <Column field="severity_name" header={t('Name')} sortable style={{ minWidth: '5rem' }} />
                    <Column field="level" header={t('Level')} sortable style={{ minWidth: '3rem' }} className="text-center" />
                    <Column field="description" header={t('Description')} style={{ minWidth: '25rem' }} />
                    <Column field="created_at" header={t('Created At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column field="updated_at" header={t('Updated At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column
                        header={t('Actions')}
                        body={(rowData: Severity) => (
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
                    currentPageReportTemplate={`{first} - {last} ${t('of')} {totalRecords} ${t('severity/severities')}`}
                />
            </div>

            {/* Dialogs */}
            {renderFormDialog()}
            {renderDeleteDialog()}
        </div>
    );
};

export default SeverityPage;
