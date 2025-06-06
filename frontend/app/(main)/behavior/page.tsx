'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Toast } from 'primereact/toast';
import { useTranslation } from 'react-i18next';
import axios from 'axios';

import { EntityTable } from '@/layout/components/pages/EntityTable';
import { SearchSection, SaveDialog } from '@/layout/components/pages/FormData';
import { DelDialog } from '@/layout/components/pages/DelDialog';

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

    const LABEL = 'Behavior';

    const cols = [
        { field: 'behavior_code', header: 'Code', sortable: true, style: { minWidth: '5rem' } },
        { field: 'behavior_name', header: 'Name', sortable: true, style: { minWidth: '10rem' } },
        { field: 'description', header: 'Description', style: { minWidth: '30rem' } }
    ];

    const config = [
        { key: 'behavior_code' as keyof Behavior, label: 'Behavior Code', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'behavior_name' as keyof Behavior, label: 'Behavior Name', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'description' as keyof Behavior, label: 'Description', type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
    ];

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
                throw new Error('Failed to fetch behaviors');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to fetch behaviors'),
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

    return (
        <div className="main-layout">
            <Toast ref={toast} />
            <h1 className="text-2xl font-bold mb-4">{t('Behaviors')}</h1>
            {/* Search Section Card */}
            <SearchSection label={LABEL} searchConfig={config} searchKeywords={searchKeywords} setSearchKeywords={setSearchKeywords} onSearch={onSearch} openEditDialog={openEditDialog} getAll={getAll} t={t} />

            {/* Behavior Data Table */}
            <EntityTable<Behavior>
                data={behaviors}
                loading={loading}
                columns={cols}
                totalRecords={totalRecords}
                emptyMessage={'No Behaviors found'}
                dataKey="_id"
                sortField={sortField}
                sortOrder={sortOrder}
                onSort={(e) => {
                    setSortField(e.sortField);
                    setSortOrder(e.sortOrder);
                }}
                onPageChange={onPageChange}
                rowsPerPage={rowsPerPage}
                currentPage={currentPage}
                onEdit={openEditDialog}
                onDelete={openDeleteDialog}
                t={t}
            />
            {/* Dialogs */}
            <SaveDialog<Behavior> label={LABEL} saveConfig={config} isEditing={isEditing} formData={formData} setFormData={setFormData} saveFunction={saveBehavior} displayEditDialog={displayEditDialog} hideEditDialog={hideEditDialog} t={t} />
            <DelDialog<Behavior> label={LABEL} display={displayDeleteDialog} toDelete={behaviorToDelete} identifier="behavior_code" onCancel={hideDeleteDialog} onDelete={deleteBehavior} t={t} />
        </div>
    );
};

export default BehaviorPage;
