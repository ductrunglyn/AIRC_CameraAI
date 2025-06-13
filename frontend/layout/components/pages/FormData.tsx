import React, { useState, useEffect, useRef } from 'react';
import { format, parse, isValid } from 'date-fns';

import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { Dialog } from 'primereact/dialog';
import { AutoComplete } from 'primereact/autocomplete';
import { useSuggestions } from '../../hooks/useSuggestions';

import { SearchButtons } from './SearchButtons';
import { FormButtons } from './FormButtons';
import { ForeignKeySelect } from './ForeignKeySelect';
import { HybridDateInput } from './CalendarSearch';

// import "../../../styles/layout/layout.scss";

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
}

interface SearchSectionProps<T> {
    label: string;
    endpoint?: string;
    searchConfig: FieldConfig<T>[];
    searchKeywords: Partial<T>;
    setSearchKeywords: React.Dispatch<React.SetStateAction<Partial<T>>>;
    onSearch: () => void;
    openEditDialog: () => void;
    getAll: () => void;
    t?: (key: string) => string;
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
}

function SearchSection<T>({ label, endpoint, searchConfig, searchKeywords, setSearchKeywords, onSearch, openEditDialog, getAll, t = (key: string) => key }: SearchSectionProps<T>) {
    const searchTriggerRef = useRef(false);
    useEffect(() => {
        if (searchTriggerRef.current === true) {
            onSearch();
            searchTriggerRef.current = false;
        }
    }, [searchKeywords]);

    const handleEnterKey = (e: React.KeyboardEvent<HTMLInputElement | HTMLDivElement | HTMLTextAreaElement | any>) => {
        if (e.key === 'Enter') {
            onSearch();
        }
    };

    // For calendar parsing
    const parseFlexibleDate = (input: string): Date | null => {
        const formats = ['dd/MM/yyyy', 'dd/MM', 'MM/yyyy', 'yyyy'];
        for (const format of formats) {
            const parsed = parse(input, format, new Date());
            if (isValid(parsed)) return parsed;
        }
        return null;
    };

    const validateDateInput = (input: string): boolean => {
        return parseFlexibleDate(input) !== null;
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
                            {config.type === 'calendar' &&
                                (() => {
                                    const dateValue = parseFlexibleDate(String(value));
                                    return (
                                        <Calendar
                                            value={value ? parse(String(value ?? ''), 'dd/MM/yyyy', new Date()) : null}
                                            onChange={(e) => setSearchKeywords({ ...searchKeywords, [kw]: e.value ? format(e.value as Date, 'dd/MM/yyyy') : '' })}
                                            placeholder={t(config.placeholder || 'Select a date')}
                                            dateFormat="dd/mm/yy"
                                            showIcon
                                            showButtonBar
                                            style={config.searchStyle}
                                        />
                                        // <div>
                                        //     <Calendar
                                        //         value={value && parseFlexibleDate(String(value))}
                                        //         className={`${!isValid(dateValue) && dateValue ? 'p-invalid' : ''}`}
                                        //         onChange={(e) => {
                                        //             const raw = e.value;
                                        //             const dateStr = raw instanceof Date ? format(raw, 'dd/MM/yyyy') : '';
                                        //             setSearchKeywords({ ...searchKeywords, [kw]: dateStr });
                                        //         }}
                                        //         onBlur={(e) => {
                                        //             const isValid = validateDateInput(e.target.value);
                                        //         }}
                                        //         placeholder={t(config.placeholder || 'Select or type a date')}
                                        //         dateFormat="dd/mm/yy"
                                        //         showIcon
                                        //         showButtonBar
                                        //         style={config.searchStyle}
                                        //     />
                                        //     {!isValid(dateValue) && dateValue && <small className="p-error">{'Invalid date format. Please use dd/MM/yyyy, dd/MM, MM/yyyy, or yyyy'}</small>}
                                        // </div>
                                    );
                                })()}
                            {config.type === 'hybridCalendar' && (
                                <HybridDateInput
                                    kw={String(kw)}
                                    endpoint={endpoint || String(label).toLowerCase()}
                                    config={{
                                        placeholder: config.placeholder || 'Enter date',
                                        debounceTime: config.debounceTime || 300,
                                        searchStyle: config.searchStyle
                                    }}
                                    fetchSuggestions={async (keyword: string) => {
                                        const url = `/api/${endpoint || String(label).toLowerCase()}?${String(kw)}=${encodeURIComponent(keyword)}`;
                                        const response = await fetch(url);

                                        if (!response.ok) {
                                            console.error('Failed to fetch suggestions');
                                            return [];
                                        }

                                        const data = await response.json();

                                        // Transform to match AutoComplete format
                                        return data.data.map((item: any) => {
                                            const date = new Date(item.birth_date);
                                            const formatted = format(date, 'dd/MM/yyyy');
                                            return {
                                                value: formatted,
                                                fullDate: formatted
                                            };
                                        });
                                    }}
                                    setSearchKeywords={(newKeywords) => {
                                        // Update the parent state with selected value
                                        setSearchKeywords((prev) => ({
                                            ...prev,
                                            ...newKeywords
                                        }));
                                    }}
                                />
                            )}

                            {(config.type === 'text' || config.type === 'textarea' || config.type === 'autocomplete') &&
                                (() => {
                                    // Use the useSuggestions hook for autocomplete
                                    const { results, setResults, loading, fetchSuggestions } = useSuggestions({
                                        endpoint: endpoint || String(label).toLowerCase(),
                                        searchKey: kw,
                                        labelKey: config.labelKey || kw,
                                        valueKey: kw
                                    });
                                    // Check subtype validation
                                    const isValid = (val: string): boolean => {
                                        if (val === '') return true;
                                        if (config.subtype === 'number') return /^\d+$/.test(val);
                                        if (config.subtype === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
                                        return true; // default for string/textarea
                                    };
                                    const [isDirty, setIsDirty] = useState(false); // track if user typed anything
                                    const [query, setQuery] = useState('');
                                    useEffect(() => {
                                        if (value === undefined || value === '') {
                                            setQuery('');
                                            setIsDirty(false);
                                        }
                                    }, [value]);
                                    // Textarea Handler
                                    function formatMatchPreview(text: string, keyword: string): string {
                                        if (!text || !keyword) return text;
                                        text = String(text || '');
                                        keyword = String(keyword || '');
                                        const safeKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                                        const words = text.trim().split(/\s+/);
                                        const joined = words.join(' ');
                                        const lowered = joined.toLowerCase();
                                        const loweredKeyword = keyword.toLowerCase();
                                        const matchStart = lowered.indexOf(loweredKeyword);

                                        if (matchStart === -1) {
                                            // No match — return only first 5 words
                                            return words.slice(0, 5).join(' ') + (words.length > 5 ? ' ...' : '');
                                        }

                                        // Convert character index to word index
                                        let matchWordIndex = -1;
                                        let charCount = 0;
                                        for (let i = 0; i < words.length; i++) {
                                            charCount += words[i].length + 1; // +1 for space
                                            if (charCount > matchStart) {
                                                matchWordIndex = i;
                                                break;
                                            }
                                        }

                                        const firstWords = words.slice(0, 5).join(' ');
                                        const before = words.slice(Math.max(0, matchWordIndex - 3), matchWordIndex).join(' ');
                                        const matchRegex = new RegExp(safeKeyword, 'i');
                                        const highlightedText = joined.replace(matchRegex, '<strong>$&</strong>');
                                        const wordsWithHighlight = highlightedText.trim().split(/\s+/);

                                        const keywordWordCount = keyword.trim().split(/\s+/).length;

                                        const after = wordsWithHighlight.slice(matchWordIndex + 1, matchWordIndex + keywordWordCount + 4).join(' ');
                                        const highlightedMatch = wordsWithHighlight[matchWordIndex]; // this now includes <strong> if match is within
                                        const context = `${before} ${highlightedMatch} ${after}`.trim();

                                        const showTrailingDots = matchWordIndex + 3 < words.length;

                                        const result =
                                            matchWordIndex < 5
                                                ? firstWords.replace(matchRegex, '<strong>$&</strong>') + (words.length <= 8 ? words.slice(5, 8).join(' ') : ` ${words.slice(5, 8).join(' ')} ...`)
                                                : `${firstWords} ... ${context}${showTrailingDots ? ' ...' : ''}`;

                                        return result;
                                    }
                                    // Debounce logic
                                    const [timer, setTimer] = useState<NodeJS.Timeout>();
                                    const search = (event: { query: string }) => {
                                        if (timer) {
                                            clearTimeout(timer);
                                        }
                                        const keyword = event.query;
                                        if (!keyword || keyword.trim() === '') {
                                            setResults([]);
                                            return;
                                        }
                                        if (!isValid(keyword)) {
                                            setResults([]);
                                            return;
                                        }
                                        const newTimer = setTimeout(async () => {
                                            let suggestions = await fetchSuggestions(keyword);
                                            suggestions = suggestions?.map((item) => ({
                                                label: formatMatchPreview(item.value, keyword),
                                                value: item.value
                                            }));
                                            setResults(suggestions);
                                        }, config.debounceTime || 300);

                                        setTimer(newTimer);
                                    };

                                    return (
                                        <div>
                                            <AutoComplete
                                                className={`${!isValid(query) && isDirty ? 'p-invalid' : ''}`}
                                                onKeyDown={handleEnterKey}
                                                value={query}
                                                suggestions={results}
                                                completeMethod={search}
                                                onChange={(e) => {
                                                    setQuery(e.value);
                                                    setIsDirty(true);
                                                    const val = config.subtype === 'number' ? parseInt(e.value) : e.value;
                                                    setSearchKeywords({ ...searchKeywords, [kw]: val });
                                                }}
                                                onSelect={(e) => {
                                                    setQuery(e.value.value);
                                                    searchTriggerRef.current = true;
                                                    const val = e.value.value === '' ? undefined : config.subtype === 'number' ? parseInt(e.value.value) : e.value.value;
                                                    setSearchKeywords({ ...searchKeywords, [kw]: val });
                                                }}
                                                field="label"
                                                placeholder={config.placeholder}
                                                forceSelection={false}
                                                style={config.searchStyle}
                                                itemTemplate={(item) => <span dangerouslySetInnerHTML={{ __html: item.label }} />}
                                            />
                                            {!isValid(query) && isDirty && <small className="p-error">{config.subtype === 'number' ? 'Please enter a valid number.' : 'Invalid format.'}</small>}
                                        </div>
                                    );
                                })()}
                            {config.type === 'foreignkey' && (
                                <ForeignKeySelect
                                    value={String(value ?? '')}
                                    onKeyDown={handleEnterKey}
                                    onChange={(val) => setSearchKeywords({ ...searchKeywords, [kw]: val })}
                                    onSelect={() => {
                                        searchTriggerRef.current = true;
                                    }}
                                    endpoint={config.endpoint || `${String(kw).replace('_id', 's')}`}
                                    displayField={config.displayField || `${String(kw).replace('_id', 'display')}`}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
            <SearchButtons label={label} openEditDialog={openEditDialog} getAll={getAll} onSearch={onSearch} t={t} />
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
                                    value={value ? parse(String(value ?? ''), 'dd/MM/yyyy', new Date()) : null}
                                    onChange={(e) => setFormData({ ...formData, [kw]: e.value ? format(e.value as Date, 'MM/dd/yyyy') : '' })}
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
                    );
                })}
            </div>
            <FormButtons onSave={saveFunction} onCancel={hideEditDialog} t={t} />
        </Dialog>
    );
}

export { SearchSection, SaveDialog };
export type { FieldConfig };
