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
import { Paginator } from 'primereact/paginator';
import axios from 'axios';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';

// PrimeReact styles (these might be imported globally elsewhere)
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import '../../../styles/layout/layout.scss';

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

interface PersonSearchCriteria {
    person_code?: string;
    full_name?: string;
    birth_date?: Date;
    gender?: string;
    email?: string;
    phone_number?: string;
    address?: string;
    position_id?: string;
    latest_image_version?: number;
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
    const [searchKeywords, setSearchKeywords] = useState<Partial<PersonSearchCriteria>>({});
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    const toast = useRef<any>(null);
    const { t } = useTranslation();
    const dt = useRef<any>(null);

    useEffect(() => {
        fetchPeople(currentPage + 1, rowsPerPage);
    }, [currentPage, rowsPerPage]);

    const fetchPeople = async (page: number, limit: number, keywords?: Partial<PersonSearchCriteria>) => {
        try {
            setLoading(true);
            let url = `${NEXT_PUBLIC_API_BASE_URL}/people?page=${page}&limit=${limit}`;
            if (keywords) {
                Object.entries(keywords).forEach(([key, value]) => {
                    if (value !== undefined && value !== '') {
                        if (key === 'birth_date') {
                            url += `&${encodeURIComponent(key)}=${encodeURIComponent(reformatDate(value as string))}`;
                        } else {
                            url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
                        }
                    }
                });
            }
            const response = await axios.get<ApiResponse>(url);
            if (response.data.success) {
                setPeople(response.data.data);
                setTotalRecords(response.data.total);
            } else {
                throw new Error('Cannot load personnel data');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Lỗi'),
                detail: t('Cannot load personnel data'),
                life: 3000
            });
            console.error('Error while loading personnel data:', error);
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
        fetchPeople(1, rowsPerPage, searchKeywords);
    };

    const getAll = () => {
        setCurrentPage(0);
        fetchPeople(1, rowsPerPage, {});
        setSortField(undefined);
        setSortOrder(undefined);
        setSearchKeywords({});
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
            console.error('Error formatting date:', error);
            return '';
        }
    };

    const formatDateTime = (dateTimeStr: string) => {
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            console.error('Error formatting datetime:', error);
            return '';
        }
    };

    const reformatDate = (dateString: string) => {
        try {
            const date = new Date(dateString);
            return format(date, 'yyyy-MM-dd');
        } catch (error) {
            console.error('Error formatting date:', error);
            return '';
        }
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
        return rowData.latest_image_version > 0 ? <Tag severity="success" value={rowData.latest_image_version.toString()} /> : <Tag severity="warning" value={t('Unavailable')} />;
    };

    const savePerson = async () => {
        try {
            if (formData._id) {
                // Update existing person
                const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/people/${formData._id}`, formData);
                console.log('Submitted Data:', formData);
                console.log('API Response:', response.data);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Person updated successfully'),
                        life: 3000
                    });
                } else {
                    throw new Error('Failed to update person');
                }
            } else {
                // Add new person
                const response = await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/people`, formData);
                if (response.data.success) {
                    toast.current.show({
                        severity: 'success',
                        summary: t('Success'),
                        detail: t('Person added successfully'),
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
                summary: t('Error'),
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
            const response = await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/people/${personToDelete._id}`);
            if (response.data.success) {
                toast.current.show({
                    severity: 'success',
                    summary: t('Success'),
                    detail: t('Person deleted successfully'),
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
                summary: t('Error'),
                detail: t('Failed to delete person'),
                life: 3000
            });
            console.error('Error while deleting person:', error);
        } finally {
            setPersonToDelete(null);
        }
    };

    const renderFormDialog = () => {
        return (
            <Dialog header={isEditing ? `${t('Edit person')}` : `${t('Add person')}`} visible={displayEditDialog} style={{ width: '40vw' }} onHide={hideEditDialog}>
                <div className="grid p-fluid">
                    <div className="col-6">
                        <label>{t('Code')}</label>
                        <InputText value={formData.person_code || ''} onChange={(e) => setFormData({ ...formData, person_code: e.target.value })} readOnly={isEditing} />
                    </div>
                    <div className="col-6">
                        <label>{t('Gender')}</label>
                        <Dropdown
                            value={formData.gender || ''}
                            options={[
                                { label: `${t('Male')}`, value: 'Male' },
                                { label: `${t('Female')}`, value: 'Female' },
                                { label: `${t('Other')}`, value: 'Other' }
                            ]}
                            onChange={(e) => setFormData({ ...formData, gender: e.value })}
                            placeholder={t('Select Gender')}
                        />
                    </div>
                    <div className="col-12">
                        <label>{t('Full Name')}</label>
                        <InputText value={formData.full_name || ''} onChange={(e) => setFormData({ ...formData, full_name: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Birthdate')}</label>
                        <Calendar
                            value={formData.birth_date ? new Date(formData.birth_date) : null}
                            onChange={(e) => setFormData({ ...formData, birth_date: e.value ? format(e.value as Date, 'yyyy-MM-dd') : '' })}
                            dateFormat="dd/mm/yy"
                            showIcon
                            showButtonBar
                            placeholder={t('Select Birthdate')}
                            required
                        />
                    </div>
                    <div className="col-12">
                        <label>{t('Email')}</label>
                        <InputText value={formData.email || ''} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Phone Number')}</label>
                        <InputText value={formData.phone_number || ''} onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Address')}</label>
                        <InputText value={formData.address || ''} onChange={(e) => setFormData({ ...formData, address: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Position ID')}</label>
                        <InputText value={formData.position_id || ''} onChange={(e) => setFormData({ ...formData, position_id: e.target.value })} />
                    </div>
                    <div className="col-12">
                        <label>{t('Latest Image Version')}</label>
                        <InputText type="number" value={(formData.latest_image_version ?? 0).toString()} onChange={(e) => setFormData({ ...formData, latest_image_version: !isEditing ? 0 : parseInt(e.target.value) })} readOnly={!isEditing} />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button label={t('Save')} icon="pi pi-check" onClick={savePerson} className="p-button-success mr-2" />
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
                        <Button label={t('Yes')} icon="pi pi-check" onClick={deletePerson} className="p-button-danger" />
                        <Button
                            label={t('No')}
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
                    <span>{t('Are you sure you want to delete')} {personToDelete?.person_code == undefined ? `${t('this person')}` : `${t('person')} ${personToDelete?.person_code}`}?</span>
                </div>
            </Dialog>
        );
    };

    const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement | HTMLDivElement>) => {
        if (e.key === 'Enter') {
            onSearch();
        }
    };

    return (
        <div className="main-layout">
            <Toast ref={toast} />
            <h1 className="text-2xl font-bold mb-4">{t('People')}</h1>
            {/* Search Section Card */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <div className="grid p-fluid">
                    <div className="col-4">
                        <label>{t('Person Code')}</label>
                        <InputText value={searchKeywords.person_code || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, person_code: e.target.value })} onKeyDown={handleEnterKey} />
                    </div>
                    <div className="col-4">
                        <label>{t('Gender')}</label>
                        <Dropdown
                            value={searchKeywords.gender || ''}
                            options={[
                                { label: `${t('All')}`, value: '' },
                                { label: `${t('Male')}`, value: 'Male' },
                                { label: `${t('Female')}`, value: 'Female' },
                                { label: `${t('Other')}`, value: 'Other' }
                            ]}
                            onChange={(e) => setSearchKeywords({ ...searchKeywords, gender: e.value })}
                            placeholder={t('Select Gender')}
                            onKeyDown={handleEnterKey}
                        />
                    </div>
                    <div className="col-4">
                        <label>{t('Birthdate')}</label>
                        <Calendar
                            value={searchKeywords.birth_date ? new Date(searchKeywords.birth_date) : null}
                            onChange={(e) => setSearchKeywords({ ...searchKeywords, birth_date: e.value ?? undefined })}
                            dateFormat="dd/mm/yy"
                            showIcon
                            showButtonBar
                            placeholder={t('Select Birthdate')}
                            required
                        />
                    </div>
                    <div className="col-6">
                        <label>{t('Full Name')}</label>
                        <InputText value={searchKeywords.full_name || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, full_name: e.target.value })} onKeyDown={handleEnterKey} />
                    </div>
                    <div className="col-6">
                        <label>{t('Email')}</label>
                        <InputText value={searchKeywords.email || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, email: e.target.value })} onKeyDown={handleEnterKey} />
                    </div>
                    <div className="col-6">
                        <label>{t('Phone Number')}</label>
                        <InputText value={searchKeywords.phone_number || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, phone_number: e.target.value })} onKeyDown={handleEnterKey} />
                    </div>
                    <div className="col-6">
                        <label>{t('Address')}</label>
                        <InputText value={searchKeywords.address || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, address: e.target.value })} onKeyDown={handleEnterKey} />
                    </div>
                    <div className="col-9">
                        <label>{t('Position ID')}</label>
                        <InputText value={searchKeywords.position_id || ''} onChange={(e) => setSearchKeywords({ ...searchKeywords, position_id: e.target.value })} onKeyDown={handleEnterKey} />
                    </div>
                    <div className="col-3">
                        <label>{t('Latest Image Version')}</label>
                        <InputText
                            type="number"
                            value={searchKeywords.latest_image_version !== undefined ? searchKeywords.latest_image_version.toString() : ''}
                            onChange={(e) => setSearchKeywords({ ...searchKeywords, latest_image_version: e.target.value === '' ? undefined : parseInt(e.target.value) })}
                            onKeyDown={handleEnterKey}
                        />
                    </div>
                </div>
                <div className="flex justify-content-end mt-3">
                    <Button
                        label={t('Add Person')}
                        icon="pi pi-plus"
                        onClick={() => {
                            openEditDialog();
                        }}
                    />
                    <Button label={t('Clear Filters')} icon="pi pi-filter-slash" onClick={getAll} className="p-button-secondary mr-2 ml-auto" />
                    <Button label={t('Apply')} icon="pi pi-search" onClick={onSearch} className="p-button-success mr-2" />
                </div>
            </div>

            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <DataTable
                    ref={dt}
                    value={people}
                    paginator={false}
                    rows={rowsPerPage}
                    totalRecords={totalRecords}
                    rowsPerPageOptions={[5, 10, 25, 50]}
                    className="p-datatable-gridlines"
                    emptyMessage={t('Data not found.')}
                    loading={loading}
                    stripedRows
                    dataKey="_id"
                    sortField={sortField}
                    sortOrder={sortOrder}
                    onSort={(e) => {
                        setSortField(e.sortField);
                        setSortOrder(e.sortOrder);
                    }}
                >
                    <Column field="person_code" header={t('Code')} sortable style={{ minWidth: '5rem' }} />
                    <Column field="full_name" header={t('Name')} sortable style={{ minWidth: '14rem' }} />
                    <Column field="gender" header={t('Gender')} sortable style={{ minWidth: '5rem' }} />
                    <Column field="birth_date" header={t('Birth Date')} sortable style={{ minWidth: '10rem' }} body={(rowData) => formatDate(rowData.birth_date)} />
                    <Column field="email" header={t('Email')} sortable style={{ minWidth: '14rem' }} />
                    <Column field="phone_number" header={t('Phone Number')} style={{ minWidth: '10rem' }} />
                    <Column field="address" header={t('Address')} style={{ minWidth: '14rem' }} />
                    <Column field="position_id" header={t('Position ID')} sortable style={{ minWidth: '10rem' }} body={positionBodyTemplate} />
                    <Column field="latest_image_version" header={t('Image Version')} sortable style={{ minWidth: '5rem' }} className="text-center" body={imageVersionBodyTemplate} />
                    <Column field="created_at" header={t('Created At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column field="updated_at" header={t('Updated At')} sortable style={{ minWidth: '12rem' }} body={(rowData) => formatDateTime(rowData.created_at)} />
                    <Column
                        header={t('Actions')}
                        body={(rowData: Person) => (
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
                    currentPageReportTemplate={`{first} - {last} ${t('of')} {totalRecords} ${t('person/people')}`}
                />
            </div>

            {/* Dialogs */}
            {renderFormDialog()}
            {renderDeleteDialog()}
        </div>
    );
};

export default PersonManagements;
