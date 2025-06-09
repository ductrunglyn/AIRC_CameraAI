import React from 'react';
import { Button } from 'primereact/button';

interface FormButtonsProps {
    onSave: () => void;
    onCancel: () => void;
    t?: (key: string) => string;
}

export function FormButtons({ onSave, onCancel, t = (key) => key }: FormButtonsProps) {
    return (
        <div className="flex justify-content-end mt-3">
            <Button label={t('Save')} icon="pi pi-check" onClick={onSave} className="p-button-success mr-2" />
            <Button label={t('Cancel')} icon="pi pi-times" onClick={onCancel} className="p-button-text" />
        </div>
    );
}
