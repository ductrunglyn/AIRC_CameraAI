'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, useRef } from 'react';
import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface useSuggestionsOptions<T> {
    endpoint: string;
    searchKey: keyof T;
    labelKey?: keyof T;
    valueKey?: keyof T;
}

export function useSuggestions<T>({ endpoint, searchKey, labelKey, valueKey = '_id' as keyof T }: useSuggestionsOptions<T>) {
    const queryClient = useQueryClient();
    const lastQueryRef = useRef('');
    const fetchSuggestions = async ({ queryKey }: { queryKey: any[] }) => {
        const [_endpoint, _searchKey, _q] = queryKey;
        if (!_q) return [];
        try {
            let url = `${NEXT_PUBLIC_API_BASE_URL}/${_endpoint}?limit=100&`;
            if (_searchKey) {
                url += `${encodeURIComponent(_searchKey as string)}=${encodeURIComponent(_q)}`;
            }
            const response = await axios.get(url);
            const data: T[] = response.data.data || [];
            const seen = new Set();
            return data
                .map((item) => ({
                    label: item[labelKey || searchKey] as string,
                    value: item[valueKey] ?? item[searchKey]
                }))
                .filter((entry) => {
                    if (seen.has(entry.label)) return false;
                    seen.add(entry.label);
                    return true;
                });
        } catch (err) {
            console.error(`Suggestion fetch failed for ${_endpoint}.${_searchKey as string}`, err);
            return [];
        }
    };

    const {
        data: results = [],
        isFetching: loading,
        error,
        refetch
    } = useQuery({
        queryKey: [endpoint, searchKey, ''],
        queryFn: fetchSuggestions,
        enabled: false,
        staleTime: 5 * 60 * 1000
    });

    const getSuggestions = async (q: string) => {
        lastQueryRef.current = q;
        const res = await queryClient.fetchQuery({
            queryKey: [endpoint, searchKey, q],
            queryFn: fetchSuggestions,
            staleTime: 5 * 60 * 1000,
        });
        return res;
    };

    return { results, loading, error, getSuggestions };
}
