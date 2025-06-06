import React from 'react';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { Dialog } from 'primereact/dialog';
import { format } from 'date-fns';

import { SearchButtons } from './SearchButtons';
import { FormButtons } from './FormButtons';

interface Config<T> {
    key: keyof T;
    label: string;
    type: 'text' | 'textarea' | 'dropdown' | 'calendar' | string;
    subtype?: 'number' | undefined;
    searchClassNames?: string[];
    searchStyle?: React.CSSProperties;
    saveClassNames?: string[];
    saveStyle?: React.CSSProperties;
    placeholder?: string;
    options?: { label: string; value: any }[];
    readOnly?: boolean;
}

interface SearchSectionProps<T> {
    label: string;
    searchConfig: Config<T>[];
    searchKeywords: Partial<T>;
    setSearchKeywords: React.Dispatch<React.SetStateAction<Partial<T>>>;
    onSearch: () => void;
    openEditDialog: () => void;
    getAll: () => void;
    t?: (key: string) => string;
}

interface SaveDialogProps<T> {
    label: string;
    saveConfig: Config<T>[];
    isEditing: boolean;
    formData: Partial<T>;
    setFormData: React.Dispatch<React.SetStateAction<Partial<T>>>;
    saveFunction: () => void;
    displayEditDialog: boolean;
    hideEditDialog: () => void;
    t?: (key: string) => string;
}


function SearchSection<T>({ label, searchKeywords, searchConfig, setSearchKeywords, onSearch, openEditDialog, getAll, t = (key: string) => key }: SearchSectionProps<T>) {
    const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement | HTMLDivElement | HTMLTextAreaElement>) => {
        if (e.key === 'Enter') {
            onSearch();
        }
    };

    return (
        <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
            <div className="grid p-fluid">
                {searchConfig.map((config, index) => {
                    const kw = config.key as keyof T;
                    const value = searchKeywords[kw];
                    return (
                        <div className={config.searchClassNames?.join(' ')} key={index}>
                            <label>{t(config.label)}</label>
                            {config.type === 'text' && (
                                <InputText
                                    type={config.subtype || 'text'}
                                    onKeyDown={handleEnterKey}
                                    value={String(value ?? '')}
                                    onChange={(e) => setSearchKeywords({ ...searchKeywords, [kw]: e.target.value === '' ? undefined : config.subtype === 'number' ? parseInt(e.target.value) : e.target.value })}
                                    style={config.searchStyle}
                                />
                            )}
                            {config.type === 'textarea' && (
                                <InputTextarea onKeyDown={handleEnterKey} value={String(value ?? '')} onChange={(e) => setSearchKeywords({ ...searchKeywords, kw: e.target.value })} autoResize style={config.searchStyle} />
                            )}
                            {config.type === 'dropdown' && (
                                <Dropdown
                                    onKeyDown={handleEnterKey}
                                    value={value || ''}
                                    options={config.options?.map((opt) => ({ label: t(opt.label), value: opt.value })) || []}
                                    onChange={(e) => setSearchKeywords({ ...searchKeywords, [kw]: e.value })}
                                    placeholder={t(config.placeholder || 'Select an option')}
                                    style={config.searchStyle}
                                />
                            )}
                            {config.type === 'calendar' && (
                                <Calendar
                                    value={value ? new Date(String(value ?? '')) : null}
                                    onChange={(e) => setSearchKeywords({ ...searchKeywords, [kw]: e.value ?? undefined })}
                                    placeholder={t(config.placeholder || 'Select a date')}
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                    showButtonBar
                                    style={config.searchStyle}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
            <SearchButtons
                label={label}
                openEditDialog={openEditDialog}
                getAll={getAll}
                onSearch={onSearch}
                t={t}
            />
        </div>
    );
}

function SaveDialog<T>({ label, saveConfig, isEditing, formData, setFormData, saveFunction, displayEditDialog, hideEditDialog, t = (key: string) => key }: SaveDialogProps<T>) {
    return (
         <Dialog header={isEditing ? `${t(`Edit ${label}`)}` : `${t(`Add ${label}`)}`} visible={displayEditDialog} style={{ width: '40vw' }} onHide={hideEditDialog}>
            <div className="grid p-fluid">
                {saveConfig.map((config, index) => {
                    const kw = config.key as keyof T;
                    const value = formData[kw];
                    return (
                        <div className={config.saveClassNames?.join(' ')} key={index}>
                            <label>{t(config.label)}</label>
                            {config.type === 'text' && (
                                <InputText
                                    type={config.subtype || 'text'}
                                    value={String(value ?? '')}
                                    onChange={(e) => setFormData({ ...formData, [kw]: e.target.value === '' ? undefined : config.subtype === 'number' ? parseInt(e.target.value) : e.target.value })}
                                    style={config.saveStyle}
                                    readOnly={config.readOnly}
                                />
                            )}
                            {config.type === 'textarea' && (
                                <InputTextarea
                                    value={String(value ?? '')}
                                    onChange={(e) => setFormData({ ...formData, [kw]: e.target.value })}
                                    autoResize
                                    style={config.saveStyle}
                                    readOnly={config.readOnly}
                                />
                            )}
                            {config.type === 'dropdown' && (
                                <Dropdown
                                    value={value || ''}
                                    options={config.options?.map((opt) => ({ label: t(opt.label), value: opt.value })) || []}
                                    onChange={(e) => setFormData({ ...formData, [kw]: e.target.value })}
                                    placeholder={t(config.placeholder || 'Select an option')}
                                    style={config.saveStyle}
                                    readOnly={config.readOnly}
                                />
                            )}
                            {config.type === 'calendar' && (
                                <Calendar
                                    value={value ? new Date(String(value ?? '')) : null}
                                    onChange={(e) => setFormData({ ...formData, [kw]: e.target.value ? format(e.target.value as Date, 'yyyy-MM-dd') : '' })}
                                    placeholder={t(config.placeholder || 'Select a date')}
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                    showButtonBar
                                    style={config.saveStyle}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
            <FormButtons
                onSave={saveFunction}
                onCancel={hideEditDialog}
                t={t}
            />
         </Dialog>
    )
}

export { SearchSection, SaveDialog };