'use client';

import React, { useEffect, useState, useRef } from 'react';
import { AutoComplete } from 'primereact/autocomplete';
import { useSuggestions } from '../../../hooks/useSuggestions'; // Adjust the import path as needed
import { formatMatchPreview } from '../../../utils/highlightUtils';
import { Button } from 'primereact/button';
import { on } from 'events';

interface SearchableAutoCompleteProps<T> {
    kw: keyof T;
    value: any;
    localData?: any[];
    endpoint: string;
    placeholder?: string;
    debounceTime?: number;
    subtype?: 'text' | 'number' | 'email' | string;
    onChange: (value: any) => void;
    onSelect?: (e: { value: any }) => void;
    onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
    onClear?: () => void;
    searchStyle?: React.CSSProperties;
    className?: string;
}

export function SearchableAutoComplete<T>({
    kw,
    value,
    localData,
    placeholder = '',
    debounceTime = 300,
    subtype = 'text',
    endpoint,
    onChange,
    onSelect = () => {},
    onKeyDown = () => {},
    onClear = () => {},
    searchStyle,
    className
}: SearchableAutoCompleteProps<T>) {
    const { getSuggestions } = useSuggestions({
        endpoint,
        searchKey: kw,
        labelKey: kw,
        valueKey: kw
    });

    const [query, setQuery] = useState<string>(value ?? '');
    const [isDirty, setIsDirty] = useState(false);
    const [localResults, setLocalResults] = useState<any[]>([]);
    const [timer, setTimer] = useState<NodeJS.Timeout>();
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (value === '' || value === undefined) {
            setQuery('');
            setIsDirty(false);
        }
    }, [value]);

    const isValidInput = (val: string): boolean => {
        if (!val) return true;
        if (subtype === 'number') return /^\d+$/.test(val);
        if (subtype === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
        return true;
    };

    const handleSearch = (event: { query: string }) => {
        if (timer) clearTimeout(timer);
        const keyword = event.query;

        if (!keyword.trim() || !isValidInput(keyword)) {
            setLocalResults([]);
            return;
        }

        if (subtype === 'number' && localData) {
            const newTimer = setTimeout(async () => {
                const uniqueData = Array.from(new Set(localData.filter((v) => !!v)));
                const filtered = uniqueData
                    .filter((item) => String(item).includes(keyword))
                    .map((item) => ({
                        label: formatMatchPreview(String(item), keyword),
                        value: item
                    }));
                setLocalResults(filtered);
            }, debounceTime);
            setTimer(newTimer);
            return;
        }

        const newTimer = setTimeout(async () => {
            let suggestions = await getSuggestions(keyword);
            suggestions = (suggestions ?? []).map((item) => ({
                label: formatMatchPreview(item.value as string, keyword),
                value: item.value
            }));
            setLocalResults(suggestions);
        }, debounceTime);
        setTimer(newTimer);
    };

    return (
        <div className="relative w-full" style={searchStyle}>
            <AutoComplete
                value={query}
                suggestions={localResults}
                completeMethod={handleSearch}
                onChange={(e) => {
                    setQuery(e.value);
                    setIsDirty(true);
                    onChange(subtype === 'number' ? parseInt(e.value) : e.value);
                }}
                onSelect={(e) => {
                    setQuery(e.value.value);
                    onChange(subtype === 'number' ? parseInt(e.value.value) : e.value.value);
                    if (onSelect) onSelect({ value: e.value.value });
                }}
                onKeyDown={onKeyDown}
                field="label"
                placeholder={placeholder}
                forceSelection={false}
                inputRef={inputRef}
                className={`${!isValidInput(query) && isDirty ? 'p-invalid' : ''} ${className || ''}`}
                itemTemplate={(item) => <span dangerouslySetInnerHTML={{ __html: item.label }} />}
            />
            {query && inputRef.current && (
                <button
                    type="button"
                    className="absolute text-gray-500 hover:text-black"
                    style={{
                        top: inputRef.current.offsetTop + inputRef.current.offsetHeight / 2 - 8,
                        left: inputRef.current.offsetLeft + inputRef.current.offsetWidth - 24,
                        transform: 'translateX(-50%)',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        zIndex: 10
                    }}
                    onClick={() => {
                        setQuery('');
                        onChange('');
                        onClear?.();
                    }}
                >
                    <i className="pi pi-times text-sm" />
                </button>
            )}
            {!isValidInput(query) && isDirty && <small className="p-error">{subtype === 'number' ? 'Please enter a valid number.' : 'Invalid format.'}</small>}
        </div>
    );
}
