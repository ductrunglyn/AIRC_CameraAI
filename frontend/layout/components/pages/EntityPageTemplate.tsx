// File: frontend/layout/components/pages/EntityPageTemplate.tsx
// This file serves as a template for creating entity management pages.
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Toast } from 'primereact/toast';
import { BlockUI } from 'primereact/blockui';
import { Button } from 'primereact/button';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';

import { EntityTable } from '@/layout/components/pages/EntityTable';
import { SearchSection, SaveDialog } from '@/layout/components/pages/FormData';
import { SearchButtons } from '@/layout/components/pages/SearchButtons';
import AdvancedQueryPanel from '@/layout/components/pages/AdvancedQueryPanel';
import { DelDialog } from '@/layout/components/pages/DelDialog';
import { useCrud } from '@/layout/hooks/useCrud';
import { fetchForeignKeyDropdown } from '@/layout/hooks/useForeignKeyDropdown';

// Import types
import type { FieldConfig } from '@/layout/components/pages/FormData';
import type { ColumnConfig } from '@/layout/components/pages/EntityTable';

// Import styles
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import '../../../styles/layout/layout.scss';

interface EntityPageTemplateProps<T extends { _id?: string }> {
    label: string;
    plural?: string;
    cols: ColumnConfig<T>[];
    fields: FieldConfig<T>[];
    endpoint: string;
    title: string;
    deleteIdentifier?: keyof T;
    foreignKeys?: {
        key: string;
        endpoint: string;
        displayField: string;
    }[];
    customActions?: {
        mode: 'replace' | 'add';
        buttons: ((rowData: T) => React.ReactNode)[];
    };
    addDialogExtras?: (ctx: {
        formData: Partial<T>;
        setFormData: React.Dispatch<React.SetStateAction<Partial<T>>>;
        isEditing: boolean;           // false = Add, true = Edit
      }) => React.ReactNode;
    
      beforeSaveTransform?: (
        data: Partial<T>,
        isEditing: boolean
      ) => Partial<T>;
}

function EntityPageTemplate<T extends { _id?: string }>({ label, plural, cols, fields, endpoint, title, deleteIdentifier, foreignKeys, customActions, addDialogExtras, beforeSaveTransform }: EntityPageTemplateProps<T>) {
    const { t } = useTranslation();
    const toast = useRef<any>(null);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [searchKeywords, setSearchKeywords] = useState<Partial<T>>({});
    const [searchInputs, setSearchInputs] = useState<Partial<T>>({});
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [formData, setFormData] = useState<Partial<T>>({});
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    const [displayEditDialog, setDisplayEditDialog] = useState(false);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [toDelete, setToDelete] = useState<T | null>(null);

    const [isPanelOpen, setIsPanelOpen] = useState(false);
    const [isQueryRunning, setIsQueryRunning] = useState(false);
    const [sqlQuery, setSqlQuery] = useState<string | undefined>(undefined);

    const handleSqlRun = (sql: string) => {
        setIsQueryRunning(true);
        setSqlQuery(sql);
    };

    const handleSqlCancel = () => {
        setIsQueryRunning(false);
        setSqlQuery(undefined);
    };

    const tableName = `${(plural ?? `${label}s`).toLowerCase().split(' ').join('_')}`;
    const fieldSuggestions: (keyof T | string)[] = [...cols.map((col) => col.field as keyof T), 'created_at' as keyof T, 'updated_at' as keyof T, tableName];

    const crudOptions = {
        endpoint: endpoint,
        toastRef: toast,
        successMessage: {
            read: `${t(plural || `${label}s`)} ${t('fetched successfully')}`,
            create: `${label} ${t('added successfully')}`,
            update: `${label} ${t('updated successfully')}`,
            delete: `${label} ${t('deleted successfully')}`
        },
        errorMessage: {
            read: `${t('Failed to fetch')} ${t(plural || `${label}s`)}`,
            create: `${t('Failed to add')} ${t(label)}`,
            update: `${t('Failed to update')} ${t(label)}`,
            delete: `${t('Failed to delete')} ${t(label)}`
        },
        foreignKeys: foreignKeys || [],
        page: currentPage + 1,
        limit: rowsPerPage,
        keywords: searchKeywords,
        sql: sqlQuery
    };
    const { data, loading, totalRecords, saveData, deleteData, saving, deleting } = useCrud<T>(crudOptions);

    const onPageChange = (event: { page: number; rows: number }) => {
        setCurrentPage(event.page);
        setRowsPerPage(event.rows);
    };

    const onSearch = () => {
        setCurrentPage(0);
        setSearchKeywords({ ...searchInputs });
    };

    const getAll = () => {
        setSortField(undefined);
        setSortOrder(undefined);
        setSqlQuery(undefined);
        setCurrentPage(0);
        setSearchInputs({});
        setSearchKeywords({});
    };

    const openEditDialog = (item?: T) => {
        if (item) {
            setIsEditing(true);
            setFormData({ ...item });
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

    const openDeleteDialog = (item: T) => {
        setToDelete(item);
        setDisplayDeleteDialog(true);
    };

    const hideDeleteDialog = () => {
        setDisplayDeleteDialog(false);
        setToDelete(null);
    };

    const handleSave = async () => {
        const payload = beforeSaveTransform
            ? beforeSaveTransform(formData, isEditing)
            : formData;
    
        const success = await saveData(payload);
        if (success) {
            hideEditDialog();
        }
        setFormData({});
    };      

    const handleDelete = async () => {
        const success = await deleteData(toDelete?._id || '');
        if (success) {
            hideDeleteDialog();
        }
        setToDelete(null);
    };

    const openAdvancedQueryPanel = () => {
        setIsPanelOpen(true);
    };

    const advancedQueryBlockTemplate = () => {
        return (
            <Button label={t('Advanced Query Running')} icon="pi pi-cog pi-spin" onClick={() => handleSqlCancel()} outlined className="bg-white p-button">
                <i className="ml-2 pi pi-times" />
            </Button>
        );
    };

    useEffect(() => {
        // once the query has kicked off and `loading` goes false, clear the flag
        if (!sqlQuery && !loading) {
            setIsQueryRunning(false);
        }
    }, [sqlQuery, loading]);

    const queryClient = useQueryClient();
    useEffect(() => {
        // Prefetch foreign key dropdowns
        if (!foreignKeys || foreignKeys.length === 0) return;
        foreignKeys.forEach(({ endpoint, displayField }) => {
            queryClient.prefetchQuery({
                queryKey: [endpoint, displayField, 'dropdown'],
                queryFn: () => fetchForeignKeyDropdown(endpoint, displayField),
                staleTime: 10 * 60 * 1000
            });
        });
    }, [foreignKeys, queryClient]);

    return (
        <div className="main-layout">
            <Toast ref={toast} />
            <h1 className="text-2xl font-bold mb-4">{t(title)}</h1>
            {/* Search Section Card */}
            <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
                <BlockUI blocked={isQueryRunning} autoZIndex={false} baseZIndex={0} template={advancedQueryBlockTemplate}>
                    <SearchSection
                        label={label}
                        endpoint={endpoint}
                        searchConfig={fields}
                        localData={data}
                        searchKeywords={searchKeywords}
                        setSearchKeywords={setSearchKeywords}
                        searchInputs={searchInputs}
                        setSearchInputs={setSearchInputs}
                        onSearch={onSearch}
                        t={t}
                    />
                </BlockUI>
                <SearchButtons label={label} openEditDialog={openEditDialog} getAll={getAll} onSearch={onSearch} openAdvancedQueryPanel={openAdvancedQueryPanel} t={t} />
            </div>

            {/* Data Table */}
            <EntityTable<T>
                data={data}
                loading={loading}
                columns={cols}
                totalRecords={totalRecords}
                emptyMessage={t('No Data found')}
                dataKey="_id"
                sortField={sortField}
                sortOrder={sortOrder}
                onSort={(e) => {
                    setSortField(e.sortField);
                    setSortOrder(e.sortOrder);
                }}
                onPageChange={onPageChange}
                rowsPerPage={rowsPerPage}
                currentPage={currentPage + 1}
                onEdit={openEditDialog}
                onDelete={openDeleteDialog}
                label={label}
                plural={plural}
                t={t}
                customActions={customActions}
            />
            {/* Dialogs */}
            <SaveDialog<T>
                label={label}
                saveConfig={fields}
                isEditing={isEditing}
                formData={formData}
                setFormData={setFormData}
                saveFunction={handleSave}
                displayEditDialog={displayEditDialog}
                hideEditDialog={hideEditDialog}
                t={t}
                saving={saving}
                extraTopSlot={
                    addDialogExtras
                        ? addDialogExtras({ formData, setFormData, isEditing })
                        : null
                }
            />

            <DelDialog<T> label={label} display={displayDeleteDialog} toDelete={toDelete} identifier={deleteIdentifier} onCancel={hideDeleteDialog} onDelete={handleDelete} t={t} deleting={deleting} />
            <AdvancedQueryPanel name={tableName} isOpen={isPanelOpen} onClose={() => setIsPanelOpen(false)} onRun={handleSqlRun} onCancel={handleSqlCancel} fieldSuggestions={fieldSuggestions as string[]} result={isQueryRunning ? data : null} loading={loading} t={t} />
        </div>
    );
}

export default EntityPageTemplate;
