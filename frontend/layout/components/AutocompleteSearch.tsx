'use client';

import React, { useState, useEffect } from 'react';
import { AutoComplete } from 'primereact/autocomplete';

interface AutocompleteSearchProps {
    placeholder?: string;
    fetchSuggestions: (kw: string) => Promise<{ label: string; value: any }[]>;
    onSelect: (value: any) => void;
    debounceTime?: number;
}

export const AutocompleteSearch: React.FC<AutocompleteSearchProps> = ({ placeholder = '', fetchSuggestions, onSelect, debounceTime = 300 }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<{ label: string; value: any }[]>([]);
    const [timer, setTimer] = useState<NodeJS.Timeout>();

    const search = (event: { query: string }) => {
        if (timer) {
            clearTimeout(timer);
        }
        const keyword = event.query;

        const newTimer = setTimeout(async () => {
            const suggestions = await fetchSuggestions(keyword);
            setResults(suggestions);
        }, debounceTime);

        setTimer(newTimer);
    };

    return <AutoComplete value={query} suggestions={results} completeMethod={search} onChange={(e) => setQuery(e.value)} onSelect={(e) => onSelect(e.value)} placeholder={placeholder} />;
};
