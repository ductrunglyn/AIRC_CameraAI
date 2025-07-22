import React, { useEffect, useState, useRef } from 'react';
import { parseISO, format, parse, isValid } from 'date-fns';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { useSuggestions } from '../../hooks/useSuggestions';

import { SearchButtons } from './SearchButtons';
import { FormButtons } from './FormButtons';
import { ForeignKeySelect } from './fields/ForeignKeySelect';
import { HybridDateInput } from './fields/CalendarSearch';
import { SearchableAutoComplete } from './fields/SearchableAutoComplete';
import { on } from 'events';

interface FieldConfig<T> {
    key: keyof T;
    label: string;
    type: 'text' | 'textarea' | 'dropdown' | 'calendar' | 'autocomplete' | string;
    // For custom types like 'number', 'email', etc.
    subtype?: string | undefined;
    placeholder?: string;
    readOnly?: boolean;
    // Optional properties for search and save configurations
    searchClassNames?: string[];
    searchStyle?: React.CSSProperties;
    saveClassNames?: string[];
    saveStyle?: React.CSSProperties;
    // For dropdown
    options?: { label: string; value: any }[];
    // For autocomplete
    labelKey?: keyof T;
    debounceTime?: number;
    // For foreign key
    endpoint?: string;
    displayField?: string;
    // For hybrid calendar
    tooltip?: string;
    // Custom Check
    checked?: boolean | undefined;
    customCheckFunc?: (value: any) => Promise<boolean> | boolean;
}

interface SearchSectionProps<T> {
    label: string;
    endpoint?: string;
    searchConfig: FieldConfig<T>[];
    localData?: T[];
    searchKeywords: Partial<T>;
    setSearchKeywords: React.Dispatch<React.SetStateAction<Partial<T>>>;
    searchInputs: Partial<T>;
    setSearchInputs: React.Dispatch<React.SetStateAction<Partial<T>>>;
    onSearch: () => void;
    openEditDialog: () => void;
    getAll: () => void;
    openAdvancedQueryPanel?: () => void;
    t?: (key: string) => string;
    noAdd?: boolean;
    components?: React.ReactNode[];
}

interface SaveDialogProps<T> {
    label: string;
    saveConfig: FieldConfig<T>[];
    isEditing: boolean;
    formData: Partial<T>;
    setFormData: React.Dispatch<React.SetStateAction<Partial<T>>>;
    saveFunction: () => void;
    displayEditDialog: boolean;
    hideEditDialog: () => void;
    t?: (key: string) => string;
    saving?: boolean;
}

function SearchSection<T>({
    label,
    endpoint,
    searchConfig,
    localData,
    searchKeywords,
    setSearchKeywords,
    searchInputs,
    setSearchInputs,
    onSearch,
    openEditDialog,
    getAll,
    openAdvancedQueryPanel,
    t = (key: string) => key,
    noAdd,
    components
}: SearchSectionProps<T>) {
    const searchTriggerRef = useRef(false);
    useEffect(() => {
        if (searchTriggerRef.current === true) {
            onSearch();
            searchTriggerRef.current = false;
        }
    }, [searchInputs]);

    const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement | HTMLDivElement | HTMLTextAreaElement | any>) => {
        if (e.key === 'Enter') {
            onSearch();
        }
    };

    return (
        <div className="p-4 mb-4 border-round border-1 surface-border shadow-1">
            <div className="grid p-fluid">
                {components && components.map((component) => component)}
                {searchConfig.map((config, index) => {
                    const kw = config.key as keyof T;
                    const value = searchInputs[kw];
                    const activated = searchKeywords[kw] !== undefined && searchKeywords[kw] !== '';
                    return (
                        <div className={config.searchClassNames?.join(' ')} key={index}>
                            <label>
                                {t(config.label)}
                                {config.tooltip && <i className="pi pi-info-circle text-sm text-primary" title={t(config.tooltip)} style={{ cursor: 'help' }} />}
                            </label>
                            {config.type === 'dropdown' && (
                                <Dropdown
                                    value={value || ''}
                                    options={config.options?.map((opt) => ({ label: t(opt.label), value: opt.value })) || []}
                                    onChange={(e) => {
                                        searchTriggerRef.current = true;
                                        setSearchInputs({ ...searchInputs, [kw]: e.value });
                                    }}
                                    showClear={value !== undefined && value !== ''}
                                    placeholder={t(config.placeholder || 'Select an option')}
                                    style={config.searchStyle}
                                    className={activated ? 'highlight-active' : ''}
                                />
                            )}
                            {config.type === 'calendar' &&
                                (() => {
                                    const { getSuggestions: fetchSuggestions } = useSuggestions({
                                        endpoint: endpoint || String(label).toLowerCase(),
                                        searchKey: kw
                                    });
                                    return (
                                        <div>
                                            <HybridDateInput
                                                kw={String(kw)}
                                                value={value}
                                                config={{
                                                    placeholder: config.placeholder || t('Enter date'),
                                                    debounceTime: config.debounceTime || 300,
                                                    searchStyle: config.searchStyle
                                                }}
                                                fetchSuggestions={fetchSuggestions}
                                                setSearchInputs={(newKeywords) => {
                                                    // Update the parent state with selected value
                                                    setSearchInputs((prev) => ({
                                                        ...prev,
                                                        ...newKeywords
                                                    }));
                                                }}
                                                onKeyDown={handleEnterKey}
                                                onSelect={(e) => {
                                                    searchTriggerRef.current = true;
                                                }}
                                                onClear={() => setSearchKeywords({ ...searchKeywords, [kw]: undefined })}
                                                className={activated ? 'highlight-active' : ''}
                                            />
                                        </div>
                                    );
                                })()}
                            {(config.type === 'text' || config.type === 'textarea' || config.type === 'autocomplete') && (
                                <SearchableAutoComplete
                                    kw={kw}
                                    value={value ?? ''}
                                    localData={config.subtype === 'number' ? localData?.map((item) => item[kw]) || [] : undefined}
                                    placeholder={config.placeholder}
                                    debounceTime={config.debounceTime}
                                    subtype={config.subtype as any}
                                    endpoint={endpoint || String(label).toLowerCase()}
                                    onChange={(val) => setSearchInputs({ ...searchInputs, [kw]: val })}
                                    onSelect={() => {
                                        searchTriggerRef.current = true;
                                    }}
                                    onKeyDown={handleEnterKey}
                                    onClear={() => setSearchKeywords({ ...searchKeywords, [kw]: undefined })}
                                    searchStyle={config.searchStyle}
                                    className={activated ? 'highlight-active' : ''}
                                />
                            )}
                            {config.type === 'foreignkey' && (
                                <ForeignKeySelect
                                    value={String(value ?? '')}
                                    onKeyDown={handleEnterKey}
                                    onChange={(val) => setSearchInputs({ ...searchInputs, [kw]: val })}
                                    onSelect={() => {
                                        searchTriggerRef.current = true;
                                    }}
                                    onClear={() => setSearchKeywords({ ...searchKeywords, [kw]: undefined })}
                                    endpoint={config.endpoint || `${String(kw).replace('_id', 's')}`}
                                    displayField={config.displayField || `${String(kw).replace('_id', 'display')}`}
                                    placeholder={config.placeholder || t('Select an option')}
                                    className={activated ? 'highlight-active' : ''}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
            <SearchButtons noAdd={noAdd} label={label} openEditDialog={openEditDialog} getAll={getAll} onSearch={onSearch} openAdvancedQueryPanel={openAdvancedQueryPanel} t={t} />
        </div>
    );
}

function SaveDialog<T>({ label, saveConfig, isEditing, formData, setFormData, saveFunction, displayEditDialog, hideEditDialog, t = (key: string) => key, saving }: SaveDialogProps<T>) {
    const [checkStatusMap, setCheckStatusMap] = useState<Record<string, boolean | undefined>>({});
    const [checksFailed, setChecksFailed] = useState(false);
    useEffect(() => {
        // Initialize checkStatusMap with undefined for each field
        const initialStatus: Record<string, boolean | undefined> = {};
        saveConfig.forEach((config) => {
            if (config.customCheckFunc) {
                initialStatus[String(config.key)] = false; // Start with undefined for custom checks
            }
        });
        setCheckStatusMap(initialStatus);
    }, [saveConfig]);

    const parseFlexibleDate = (input: string): Date | null => {
        if (!input) return null;
        // Try ISO string first
        let d = parseISO(input);
        if (isValid(d)) return d;
        // Fallback: try 'yyyy-MM-dd'
        d = parse(input, 'yyyy-MM-dd', new Date());
        if (isValid(d)) return d;
        // Fallback: try 'dd/MM/yyyy'
        d = parse(input, 'dd/MM/yyyy', new Date());
        if (isValid(d)) return d;
        return null;
    };

    return (
        <Dialog header={isEditing ? `${t(`Edit ${label}`)}` : `${t(`Add ${label}`)}`} visible={displayEditDialog} style={{ width: '50vw' }} onHide={hideEditDialog}>
            <div className="grid p-fluid">
                {saveConfig.map((config, index) => {
                    const kw = config.key as keyof T;
                    const value = formData[kw];
                    return (
                        <div className={config.saveClassNames?.join(' ')} key={index}>
                            <label>{t(config.label)}</label>
                            <div className="flex align-items-start gap-2">
                                <div style={{ flex: 'auto' }}>
                                    {config.type === 'text' && (
                                        <InputText
                                            type={config.subtype || 'text'}
                                            value={String(value ?? '')}
                                            onChange={(e) => setFormData({ ...formData, [kw]: e.target.value === '' ? undefined : config.subtype === 'number' ? parseInt(e.target.value) : e.target.value })}
                                            style={config.saveStyle}
                                            readOnly={config.readOnly ?? String(kw).includes('code') ? isEditing : false}
                                        />
                                    )}
                                    {config.type === 'textarea' && <InputTextarea value={String(value ?? '')} onChange={(e) => setFormData({ ...formData, [kw]: e.target.value })} autoResize style={config.saveStyle} readOnly={config.readOnly} />}
                                    {config.type === 'dropdown' && (
                                        <Dropdown
                                            value={value || ''}
                                            options={config.options?.map((opt) => ({ label: t(opt.label), value: opt.value })) || []}
                                            onChange={(e) => setFormData({ ...formData, [kw]: e.value })}
                                            placeholder={t(config.placeholder || 'Select an option')}
                                            style={config.saveStyle}
                                            readOnly={config.readOnly}
                                        />
                                    )}
                                    {config.type === 'calendar' && (
                                        <Calendar
                                            value={parseFlexibleDate(value ? String(value) : '')}
                                            onChange={(e) => setFormData({ ...formData, [kw]: e.value ? format(e.value as Date, 'yyyy-MM-dd') : '' })}
                                            placeholder={t(config.placeholder || 'Select a date')}
                                            dateFormat="dd/mm/yy"
                                            showIcon
                                            showButtonBar
                                            style={config.saveStyle}
                                        />
                                    )}
                                    {config.type === 'foreignkey' && (
                                        <ForeignKeySelect
                                            value={String(value ?? '')}
                                            onChange={(val) => setFormData({ ...formData, [kw]: val })}
                                            endpoint={config.endpoint || `${String(kw).replace('_id', 's')}`}
                                            displayField={config.displayField || `${String(kw).replace('_id', 'display')}`}
                                        />
                                    )}
                                </div>
                                {config.customCheckFunc &&
                                    (() => {
                                        const fieldKey = String(kw);
                                        const status = checkStatusMap[String(kw)];
                                        return (
                                            <Button
                                                label={t('Check')}
                                                icon="pi pi-check"
                                                className="p-button-sm"
                                                style={{ height: '100%', maxWidth: '30%' }}
                                                type="button"
                                                onClick={async () => {
                                                    const passed = await config.customCheckFunc?.(value);
                                                    setCheckStatusMap((prev) => ({ ...prev, [fieldKey]: passed }));
                                                    setChecksFailed(saveConfig.some((config) => config.customCheckFunc && checkStatusMap[String(config.key)] === false));
                                                }}
                                                severity={status === false ? 'danger' : status === true ? 'success' : 'secondary'}
                                            />
                                        );
                                    })()}
                            </div>
                        </div>
                    );
                })}
            </div>
            <FormButtons onSave={saveFunction} onCancel={hideEditDialog} t={t} loading={saving} disabled={checksFailed} />
        </Dialog>
    );
}

export { SearchSection, SaveDialog };
export type { FieldConfig };
