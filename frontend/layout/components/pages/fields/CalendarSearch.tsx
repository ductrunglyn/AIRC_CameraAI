import React, { useState, useEffect, useRef } from 'react';
import { AutoComplete } from 'primereact/autocomplete';
import { Calendar } from 'primereact/calendar';
import { parse, format, isValid } from 'date-fns';
import { formatMatchPreview } from '@/layout/utils/highlightUtils';

interface HybridDateInputProps {
    kw: string;
    value: any;
    config: {
        placeholder?: string;
        debounceTime?: number;
        searchStyle?: React.CSSProperties;
    };
    fetchSuggestions: (keyword: string) => Promise<{ label: string; value: any }[] | undefined>;
    setSearchInputs: (val: Record<string, any>) => void;
    onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
    onSelect?: (e: { value: any }) => void;
    onClear?: () => void;
    className?: string;
}

const formatRegexMap: Record<string, RegExp> = {
    'dd/MM/yyyy': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])\/(\d{4})$/,
    'dd/MM': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])$/,
    'MM/yyyy': /^(0[1-9]|1[012])\/(\d{4})$/,
    yyyy: /^(\d{4})$/
};

const isValidFmt = (val: string): boolean => {
    return Object.values(formatRegexMap).some((regex) => regex.test(val));
};

const parseFlexibleDate = (input: string, fmt: string): Date | null => {
    try {
        const parsed = parse(input, fmt, new Date());
        return isValid(parsed) ? parsed : null;
    } catch {
        return null;
    }
};

export const HybridDateInput: React.FC<HybridDateInputProps> = ({ kw, value, config, fetchSuggestions, setSearchInputs, onKeyDown = () => {}, onSelect = () => {}, onClear = () => {}, className }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<any[]>([]);
    const [isDirty, setIsDirty] = useState(false);
    const [timer, setTimer] = useState<NodeJS.Timeout>();
    const inputRef = useRef<HTMLInputElement>(null);
    const calendarRef = useRef<any>(null);

    useEffect(() => {
        if (value === undefined || value === '') {
            setQuery('');
            setIsDirty(false);
        }
    }, [value]);

    const search = (event: { query: string }) => {
        const keyword = event.query;
        if (timer) clearTimeout(timer);

        if (!keyword || !isValidFmt(keyword)) {
            setResults([]);
            return;
        }

        const newTimer = setTimeout(async () => {
            let suggestions = await fetchSuggestions(keyword);
            suggestions =
                Object.values(suggestions ?? []).map((val) => ({
                    label: formatMatchPreview(format(new Date(val.label), 'dd/MM/yyyy'), keyword),
                    value: format(new Date(val.label), 'dd/MM/yyyy')
                })) || [];
            setResults(suggestions || []);
        }, config.debounceTime || 300);

        setTimer(newTimer);
    };

    return (
        <div className="relative w-full flex align-items-center gap-2">
            <AutoComplete
                value={query}
                onKeyDown={onKeyDown}
                suggestions={results}
                completeMethod={search}
                onChange={(e) => {
                    setQuery(e.value);
                    setIsDirty(true);
                    setSearchInputs({ [kw]: e.value });
                }}
                onSelect={(e) => {
                    setQuery(e.value.value);
                    setSearchInputs({ [kw]: e.value.value });
                    onSelect?.(e);
                }}
                field="label"
                inputRef={inputRef}
                placeholder={config.placeholder}
                className={`flex-grow-1 ${!isValidFmt(query) && isDirty ? 'p-invalid' : ''} ${className || ''}`}
                style={config.searchStyle}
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
                        setIsDirty(false);
                        setSearchInputs({ [kw]: '' });
                        onClear?.();
                    }}
                >
                    <i className="pi pi-times text-sm" />
                </button>
            )}
            <button onClick={() => calendarRef.current?.show()} className="p-button p-component p-button-icon-only" type="button">
                <i className="pi pi-calendar" />
            </button>
            <Calendar
                ref={calendarRef}
                value={parseFlexibleDate(query, 'dd/MM/yyyy')}
                onChange={(e) => {
                    const formatted = format(e.value as Date, 'dd/MM/yyyy');
                    setQuery(formatted);
                    setSearchInputs({ [kw]: formatted });
                }}
                onSelect={onSelect}
                // showIcon
                showButtonBar
                placeholder="dd/MM/yyyy"
                style={{ height: 0, width: 0, padding: 0, border: 0, visibility: 'hidden', position: 'absolute', overflow: 'hidden' }}
            />
        </div>
    );
};
