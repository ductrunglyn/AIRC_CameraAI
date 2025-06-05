import React from 'react';
import { Button } from 'primereact/button';

export const ActionButtons = ({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) => {
    return (
        <div className="flex justify-center align-items-center gap-2">
            <Button icon="pi pi-pencil" onClick={onEdit} className="p-button-rounded p-button-success" />
            <Button icon="pi pi-trash" onClick={onDelete} className="p-button-rounded p-button-danger" />
        </div>
    );
};
