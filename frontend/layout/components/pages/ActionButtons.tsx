import React from 'react';
import { Button } from 'primereact/button';

export const ActionButtons = ({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) => {
    return (
        <div className="flex justify-content-center align-items-center">
            <Button icon="pi pi-pencil" onClick={onEdit} text rounded className="mr-2" />
            <Button icon="pi pi-trash" onClick={onDelete} text rounded severity='danger' />
        </div>
    );
};
