import React from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';

interface DelDialogProps<T> {
    label: string;
    display: boolean;
    toDelete: T | null;
    identifier?: keyof T;
    onCancel: () => void;
    onDelete: () => void;
    t?: (key: string) => string;
    deleting: boolean;
}

export function DelDialog<T>({ label, display, toDelete, identifier, onCancel, onDelete, t = (key) => key, deleting }: DelDialogProps<T>) {
    return (
        <Dialog
            header={t('Confirm Deletion')}
            visible={display}
            breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }} style={{ width: '450px' }}
            modal
            footer={
                <div>
                    <Button label={t('Yes')} icon="pi pi-check" onClick={onDelete} className="p-button-danger" loading={deleting}/>
                    <Button label={t('No')} icon="pi pi-times" onClick={onCancel} className="p-button-text" />
                </div>
            }
            onHide={onCancel}
        >
            <div className="flex align-items-center justify-content-center">
                <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem', color: 'var(--yellow-700)' }} />
                <span>
                    {t('Are you sure you want to delete')} {!toDelete || identifier === undefined || toDelete[identifier] === undefined ? `${t(`this ${label}`)}` : `${t(label)} ${toDelete[identifier]}`}?
                </span>
            </div>
        </Dialog>
    );
}
