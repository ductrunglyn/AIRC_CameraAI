'use client';

import React from 'react';
import { DataTable, DataTableSortEvent, DataTableValueArray } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { DTPaginator } from './DTPaginator';
// import { ActionButtons } from './ActionButtons';
import '../../../styles/layout/layout.scss';
import { format } from 'date-fns';
import { Button } from 'primereact/button';

interface ColumnConfig<T> {
    field?: string;
    header: string;
    sortable?: boolean;
    className?: string;
    style?: React.CSSProperties;
    body?: (rowData: T) => React.ReactNode;
}

interface EntityTableProps<T> {
    data: DataTableValueArray;
    loading: boolean;
    columns: ColumnConfig<T>[];
    totalRecords: number;
    emptyMessage: string;
    dataKey: string;
    sortField: string | undefined;
    sortOrder: 1 | 0 | -1 | null | undefined;
    onSort: (event: DataTableSortEvent) => void;
    onPageChange: (e: any) => void;
    rowsPerPage: number;
    currentPage: number;
    onEdit?: (rowData: T) => void;
    onDelete?: (rowData: T) => void;
    label: string;
    plural?: string;
    customActions?: {
        mode: 'replace' | 'add';
        buttons: ((rowData: T) => React.ReactNode)[];
    };
    t: (key: string) => string;
}

export function EntityTable<T>({
    data,
    loading,
    columns,
    totalRecords,
    emptyMessage,
    dataKey,
    sortField,
    sortOrder,
    onSort,
    onPageChange,
    rowsPerPage,
    currentPage,
    onEdit,
    onDelete,
    label,
    plural,
    customActions,
    t = (key: string) => key
}: EntityTableProps<T>) {
    const formatDateTime = (dateTimeStr: string) => {
        if (!dateTimeStr) return '';
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            return `${t('Invalid DateTime format')}`;
        }
    };

    const actionTemplate = (rowData: T) => {
        let buttons: React.ReactNode[] = [
                <Button key="edit_button" icon="pi pi-pencil" onClick={() => onEdit && onEdit(rowData)} text rounded className="mr-2" tooltip="Edit" />,
                <Button key="delete_button" icon="pi pi-trash" onClick={() => onDelete && onDelete(rowData)} text rounded severity="danger" tooltip="Delete" />
            ];
        if (customActions) {
            if (customActions.mode === 'replace') {
                buttons = customActions.buttons.map((button) => button(rowData));
            } else if (customActions.mode === 'add') {
                buttons.unshift(...customActions.buttons.map((button) => button(rowData)));
            }
        }
        return <div className="flex justify-content-center align-items-center">{buttons}</div>;
    };

    return (
        <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
            <DataTable
                value={data}
                loading={loading}
                paginator={false}
                rows={rowsPerPage}
                totalRecords={totalRecords}
                dataKey={dataKey}
                sortField={sortField}
                sortOrder={sortOrder}
                onSort={onSort}
                className="p-datatable-gridlines"
                emptyMessage={t(emptyMessage)}
            >
                {columns.map((col) => (
                    <Column field={col.field} header={t(col.header)} sortable={col.sortable} style={col.style} className={col.className} body={col.body ? col.body : undefined} />
                ))}
                <Column field="created_at" header={t('Created At')} sortable style={{ width: '8rem' }} body={(rowData: T) => formatDateTime((rowData as any).created_at)} />
                <Column field="updated_at" header={t('Updated At')} sortable style={{ width: '8rem' }} body={(rowData: T) => formatDateTime((rowData as any).updated_at)} />
                <Column header={t('Actions')} body={actionTemplate} style={{ minWidth: '8rem' }} headerClassName="center-datatable-header" />
            </DataTable>
            <DTPaginator first={currentPage * rowsPerPage} rows={rowsPerPage} totalRecords={totalRecords} onPageChange={onPageChange} label={label} plural={plural} t={t} />
        </div>
    );
}

export type { ColumnConfig };
