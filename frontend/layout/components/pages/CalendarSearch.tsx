// 'use client';

// import React, { useState, useEffect } from 'react';
// import { Calendar } from 'primereact/calendar';
// import { Button } from 'primereact/button';
// import { AutoComplete } from 'primereact/autocomplete';

// import { useTranslation } from 'react-i18next';
// import { format, parse } from 'date-fns';

// interface CalendarSearchProps {
//     value: Date | Date[] | undefined;
//     onChange: (date: Date | Date[] | undefined) => void;
//     onSelect?: () => void; // optional callback for when a date is selected
//     placeholder?: string;
// }

// const formatOptions = [
//     { label: 'dd/MM/yyyy', value: 'dd/MM/yyyy' },
//     { label: 'dd/MM', value: 'dd/MM' },
//     { label: 'MM/yyyy', value: 'MM/yyyy' },
//     { label: 'yyyy', value: 'yyyy' }
// ];

// const formatRegexMap: Record<string, RegExp> = {
//     'dd/MM/yyyy': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])\/(\d{4})$/,
//     'dd/MM': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])$/,
//     'MM/yyyy': /^(0[1-9]|1[012])\/(\d{4})$/,
//     yyyy: /^(\d{4})$/
// };

// const validateByFormat = (value: string, format: string): boolean => formatRegexMap[format]?.test(value) ?? false;

// export function CalendarSearch({ value, onChange, onSelect, placeholder = 'Select Date...' }: CalendarSearchProps) {
//     const { t } = useTranslation();
//     const [rawValue, setRawValue] = useState<string>(value ? (value instanceof Date ? value.toISOString() : value.map((d) => d.toISOString()).join(',')) : '');
//     const [selectedFormat, setSelectedFormat] = useState<'dd/MM/yyyy' | 'dd/MM' | 'MM/yyyy' | 'yyyy'>('dd/MM/yyyy'); // Default format, can be customized
//     const [suggestions, setSuggestions] = useState<string[]>([]);

//     return <div className="calendar-search"></div>;
// }


import React, { useState, useEffect, useRef } from 'react';
import { AutoComplete } from 'primereact/autocomplete';
import { Calendar } from 'primereact/calendar';
import { Dropdown } from 'primereact/dropdown';
import { parse, format, isValid } from 'date-fns';

interface HybridDateInputProps {
    kw: string;
    endpoint: string;
    config: {
        placeholder?: string;
        debounceTime?: number;
        searchStyle?: React.CSSProperties;
    };
    fetchSuggestions: (keyword: string) => Promise<{ label: string; value: any }[] | undefined>;
    setSearchKeywords: (val: Record<string, any>) => void;
}

const formatOptions = [
    { label: 'dd/MM/yyyy', value: 'dd/MM/yyyy' },
    { label: 'dd/MM', value: 'dd/MM' },
    { label: 'MM/yyyy', value: 'MM/yyyy' },
    { label: 'yyyy', value: 'yyyy' },
];

// const formatRegexMap: Record<string, RegExp> = {
//     'dd/MM/yyyy': /^\d{2}\/\d{2}\/\d{4}$/,
//     'dd/MM': /^\d{2}\/\d{2}$/,
//     'MM/yyyy': /^\d{2}\/\d{4}$/,
//     'yyyy': /^\d{4}$/,
// };

const formatRegexMap: Record<string, RegExp> = {
    'dd/MM/yyyy': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])\/(\d{4})$/,
    'dd/MM': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])$/,
    'MM/yyyy': /^(0[1-9]|1[012])\/(\d{4})$/,
    'yyyy': /^(\d{4})$/
};

const validateByFormat = (val: string, fmt: string): boolean => {
    return formatRegexMap[fmt].test(val);
};

const getFormat = (val: string): string => {
    if (formatRegexMap['dd/MM/yyyy'].test(val)) return 'dd/MM/yyyy';
    if (formatRegexMap['dd/MM'].test(val)) return 'dd/MM';
    if (formatRegexMap['MM/yyyy'].test(val)) return 'MM/yyyy';
    if (formatRegexMap['yyyy'].test(val)) return 'yyyy';
    return '';
}

const parseFlexibleDate = (input: string, fmt: string): Date | null => {
    try {
        const parsed = parse(input, fmt, new Date());
        return isValid(parsed) ? parsed : null;
    } catch {
        return null;
    }
};

export const HybridDateInput: React.FC<HybridDateInputProps> = ({
    kw,
    endpoint,
    config,
    fetchSuggestions,
    setSearchKeywords,
}) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<any[]>([]);
    const [selectedFormat, setSelectedFormat] = useState('dd/MM/yyyy');
    const [isDirty, setIsDirty] = useState(false);
    const [timer, setTimer] = useState<NodeJS.Timeout>();
    const calendarRef = useRef<any>(null);

    const search = (event: { query: string }) => {
        const keyword = event.query;
        if (timer) clearTimeout(timer);

        if (!keyword || !validateByFormat(keyword, selectedFormat)) {
            setResults([]);
            return;
        }

        const newTimer = setTimeout(async () => {
            const suggestions = await fetchSuggestions(keyword);
            // const formatted = suggestions?.map((item) => ({
            //     label: item.fullDate,
            //     value: item.fullDate,
            // }));
            setResults(suggestions || []);
        }, config.debounceTime || 300);

        setTimer(newTimer);
    };

    return (
        <div className="flex align-items-center gap-2">
            <AutoComplete
                value={query}
                suggestions={results}
                completeMethod={search}
                onChange={(e) => {
                    setQuery(e.value);
                    setIsDirty(true);
                    setSearchKeywords({ [kw]: e.value });
                }}
                onSelect={(e) => {
                    setQuery(e.value.value);
                    setSearchKeywords({ [kw]: e.value.value });
                }}
                field="label"
                placeholder={selectedFormat}
                className={`flex-grow-1 ${!validateByFormat(query, selectedFormat) && isDirty ? 'p-invalid' : ''}`}
                style={config.searchStyle}
            />
            <button
                onClick={() => calendarRef.current?.show()}
                className="p-button p-component p-button-icon-only"
                type="button"
            >
                <i className="pi pi-calendar" />
            </button>
            <Dropdown
                value={selectedFormat}
                options={formatOptions}
                onChange={(e) => setSelectedFormat(e.value)}
                style={{ width: '130px' }}
            />

            <Calendar
                ref={calendarRef}
                value={parseFlexibleDate(query, 'dd/MM/yyyy')}
                onChange={(e) => {
                    const formatted = format(e.value as Date, 'dd/MM/yyyy');
                    setQuery(formatted);
                    setSearchKeywords({ [kw]: formatted });
                }}
                showIcon
                placeholder="dd/MM/yyyy"
                style={{ display: 'none' }}
            />
        </div>
    );
};
