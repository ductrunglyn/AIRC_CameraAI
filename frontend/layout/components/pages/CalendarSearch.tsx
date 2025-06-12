'use client';

import React, { useState, useEffect } from 'react';
import { Calendar } from 'primereact/calendar';
import { Button } from 'primereact/button';
import { AutoComplete } from 'primereact/autocomplete';

import { useTranslation } from 'react-i18next';
import { format, parse } from 'date-fns';

interface CalendarSearchProps {
    value: Date | Date[] | undefined;
    onChange: (date: Date | Date[] | undefined) => void;
    onSelect?: () => void; // optional callback for when a date is selected
    placeholder?: string;
}

const formatOptions = [
    { label: 'dd/MM/yyyy', value: 'dd/MM/yyyy' },
    { label: 'dd/MM', value: 'dd/MM' },
    { label: 'MM/yyyy', value: 'MM/yyyy' },
    { label: 'yyyy', value: 'yyyy' }
];

const formatRegexMap: Record<string, RegExp> = {
    'dd/MM/yyyy': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])\/(\d{4})$/,
    'dd/MM': /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])$/,
    'MM/yyyy': /^(0[1-9]|1[012])\/(\d{4})$/,
    yyyy: /^(\d{4})$/
};

const validateByFormat = (value: string, format: string): boolean => formatRegexMap[format]?.test(value) ?? false;

export function CalendarSearch({ value, onChange, onSelect, placeholder = 'Select Date...' }: CalendarSearchProps) {
    const { t } = useTranslation();
    const [rawValue, setRawValue] = useState<string>(value ? (value instanceof Date ? value.toISOString() : value.map((d) => d.toISOString()).join(',')) : '');
    const [selectedFormat, setSelectedFormat] = useState<'dd/MM/yyyy' | 'dd/MM' | 'MM/yyyy' | 'yyyy'>('dd/MM/yyyy'); // Default format, can be customized
    const [suggestions, setSuggestions] = useState<string[]>([]);

    return <div className="calendar-search"></div>;
}
