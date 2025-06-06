'use client';

import React from 'react';
import { DataTable, DataTableSortEvent, DataTableValueArray } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { DTPaginator } from './DTPaginator';
import { ActionButtons } from './ActionButtons';
import '../../../styles/layout/layout.scss';

interface ColumnConfig<T> {
    field: string;
    header: string;
    sortable?: boolean;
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
    t: (key: string) => string;
}

export function EntityTable<T>({ data, loading, columns, totalRecords, emptyMessage, dataKey, sortField, sortOrder, onSort, onPageChange, rowsPerPage, currentPage, onEdit, onDelete, t = (key: string) => key }: EntityTableProps<T>) {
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
                    <Column field={col.field} header={t(col.header)} sortable={col.sortable} style={col.style} body={col.body ? col.body : undefined} />
                ))}
                <Column header={t('Actions')} body={(rowData: T) => <ActionButtons onEdit={() => onEdit && onEdit(rowData)} onDelete={() => onDelete && onDelete(rowData)} />} style={{ minWidth: '8rem' }} headerClassName='center-datatable-header'/>
            </DataTable>
            <DTPaginator first={currentPage * rowsPerPage} rows={rowsPerPage} totalRecords={totalRecords} onPageChange={onPageChange} t={t} />
        </div>
    );
}
