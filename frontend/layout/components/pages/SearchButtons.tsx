import React from 'react';
import { Button } from 'primereact/button';

interface SearchButtonsProps {
    label: string;
    openEditDialog: () => void;
    getAll: () => void;
    onSearch?: () => void;
    openAdvancedQueryPanel?: () => void;
    t?: (key: string) => string;
    noAdd?: boolean;
}

export function SearchButtons({ label, openEditDialog, getAll, onSearch, openAdvancedQueryPanel, t = (key: string) => key, noAdd }: SearchButtonsProps) {
    return (
        <div className="flex justify-content-end mt-3">
            {noAdd === undefined && (
                <Button
                    label={`${t('Add')} ${t(label)}`}
                    icon="pi pi-plus"
                    onClick={() => {
                        openEditDialog();
                    }}
                />
            )}
            <Button label={t('Clear Filters')} icon="pi pi-filter-slash" onClick={getAll} className="p-button-secondary mr-2 ml-auto" />
            <Button label={t('Apply')} icon="pi pi-search" onClick={onSearch} className="p-button-success mr-2" />
            <Button label={t('Advanced Query')} icon="pi pi-code" onClick={openAdvancedQueryPanel} className="p-button-danger" />
        </div>
    );
}
