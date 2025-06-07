import React from 'react';
import { Paginator } from 'primereact/paginator';

interface DTPaginatorProps {
    first: number;
    rows: number;
    totalRecords: number;
    onPageChange: (event: { page: number; rows: number }) => void;
    label: string;
    plural?: string;
    t?: (key: string) => string;
}

export function DTPaginator({ first, rows, totalRecords, onPageChange, label, plural, t = (key: string) => key }: DTPaginatorProps) {
    return (
        <Paginator
            first={first}
            rows={rows}
            totalRecords={totalRecords}
            rowsPerPageOptions={[5, 10, 20, 50]}
            onPageChange={onPageChange}
            className="mt-3"
            template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
            currentPageReportTemplate={`{first} - {last} ${t('of')} {totalRecords} ${t(plural ? `${label}/${plural}`: `${label}(s)`)}`}
        />
    );
}
