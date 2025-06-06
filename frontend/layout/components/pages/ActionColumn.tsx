'use client';
import React from 'react';
import { Column } from 'primereact/column';
import { ActionButtons } from './ActionButtons';
import '../../../styles/layout/layout.scss';

interface ActionColumnProps<T> {
    t?: (key: string) => string;
    onEdit: (rowData: T) => void;
    onDelete: (rowData: T) => void;
}

interface ActionColumnsProps {
    header: string;
    t?: (key: string) => string;
}

// export function ActionColumn<T>({ onEdit, onDelete, t = (key) => key}: ActionColumnProps<T>) {
//   return (
//     <Column
//       header={t('Actions')}
//       body={(rowData: T) => <ActionButtons onEdit={() => onEdit(rowData)} onDelete={() => onDelete(rowData)} />}
//       style={{ minWidth: "8rem" }}
//       headerClassName="center-datatable-header"
//     />
//   );
// }

// export function ActionColumn<T extends object>({ t = (key) => key, onEdit, onDelete }: ActionColumnProps<T>) {
//     return (<Column header={t('Actions')} style={{ minWidth: '8rem' }} />) as unknown as JSX.Element;
// }

export function ActionColumns({ header, t = (key) => key }: ActionColumnsProps) {
    return (
        <Column
            header={t("fdfdctionds")}
            // style={{ minWidth: "8rem" }}
        />
    ) as unknown as JSX.Element;
}
