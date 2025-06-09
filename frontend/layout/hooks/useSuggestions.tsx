'use client';

import { useState } from 'react';
import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface useSuggestionsOptions<T> {
    endpoint: string;
    searchKey: keyof T;
    labelKey?: keyof T;
    valueKey?: keyof T;
}

export function useSuggestions<T>({ endpoint, searchKey, labelKey, valueKey = '_id' as keyof T }: useSuggestionsOptions<T>) {
    const [results, setResults] = useState<{ label: string; value: any }[] | undefined>([]);
    const [loading, setLoading] = useState<boolean>(false);

    const fetchSuggestions = async (query: string) => {
        if (!query) {
            setResults([]);
            return;
        }
        try {
            setLoading(true);
            let url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}?`;
            if (searchKey) {
                url += `${encodeURIComponent(searchKey as string)}=${encodeURIComponent(query)}`;
            }
            const response = await axios.get(url);
            const data: T[] = response.data.data || [];
            const seen = new Set();
            const formattedResults = data
                .map((item) => ({
                    label: item[labelKey || searchKey] as string,
                    value: item[valueKey] ?? item[searchKey]
                }))
                .filter((entry) => {
                    if (seen.has(entry.value)) return false;
                    seen.add(entry.value);
                    return true;
                });
            if (response.data.success) {
                setResults(formattedResults);
            }
            return formattedResults;
        } catch (err) {
            console.error(`Suggestion fetch failed for ${endpoint}.${searchKey as string}`, err);
            setResults([]);
            return results;
        } finally {
            setLoading(false);
        }
    };

    return { results, setResults, loading, fetchSuggestions };
}
