import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useToast } from './useToast';
import { fetchDropdownMap, clearDropdownCache } from '../utils/foreignKeyUtils';
import { Toast } from 'primereact/toast';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface ApiResponse<T> {
    page: number;
    limit: number;
    total: number;
    data: T[];
    success: boolean;
    message?: string;
}

interface useCrudOptions {
    label: string;
    endpoint: string;
    toastRef?: React.RefObject<Toast>;
    successMessage?: {
        create?: string;
        read?: string;
        update?: string;
        delete?: string;
    };
    errorMessage?: {
        create?: string;
        read?: string;
        update?: string;
        delete?: string;
    };
    foreignKeys?: {
        key: string;
        endpoint: string;
        displayField: string;
    }[];
    page: number; // <-- add
    limit: number; // <-- add
    keywords?: Record<string, any>; // <-- add
}

export function useCrud<T extends Record<string, any>>({ label, endpoint, toastRef = { current: null }, successMessage = {}, errorMessage = {}, foreignKeys, page, limit, keywords = {} }: useCrudOptions) {
    const { t } = useTranslation();
    const { showSuccess, showError } = useToast({ toastRef, t });
    const dropdownCacheRef = useRef<Record<string, Record<string, string>>>({});
    const queryClient = useQueryClient();

    // --- Fetch List Function, including foreign key enrichment ---
    const fetchEntityList = async (): Promise<{ data: T[]; total: number }> => {
        let url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}?page=${page}&limit=${limit}`;
        if (keywords) {
            Object.entries(keywords).forEach(([key, value]) => {
                if (value !== undefined && value !== '') {
                    url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
                }
            });
        }
        const response = await axios.get<ApiResponse<T>>(url);

        if (!response.data.success) {
            throw new Error(response.data.message || t('Fetch failed'));
        }

        let enrichedData = response.data.data;

        // Foreign key enrichment (if needed)
        if (foreignKeys && foreignKeys.length > 0) {
            // Pre-fetch dropdowns and cache in dropdownCacheRef
            await Promise.all(
                foreignKeys.map(async ({ endpoint, displayField }) => {
                    const cacheKey = `${endpoint}::${displayField}`;
                    if (!dropdownCacheRef.current[cacheKey]) {
                        const map = await fetchDropdownMap(endpoint, displayField);
                        dropdownCacheRef.current[cacheKey] = map;
                    }
                })
            );
            enrichedData = enrichedData.map((item) => {
                const clone = { ...item };
                for (const { key, endpoint, displayField } of foreignKeys) {
                    const cacheKey = `${endpoint}::${displayField}`;
                    const map = dropdownCacheRef.current[cacheKey];
                    const id = item[key];
                    if (map && id && map[id]) {
                        (clone as Record<string, any>)[`${key}_display`] = map[id];
                    }
                }
                return clone;
            });
        }

        return {
            data: enrichedData,
            total: response.data.total
        };
    };

    // --- React Query for main entity list ---
    const { data, isLoading, error, refetch } = useQuery({
        queryKey: [endpoint, page, limit, keywords], // Query is unique per param set
        queryFn: fetchEntityList,
        placeholderData: (prev) => prev,
        staleTime: 3 * 60 * 1000 // 3 min
    });

    // --- Mutations (unchanged for now) ---
    const saveMutation = useMutation({
        mutationFn: async (formData: Partial<T> & { _id?: string }) => {
            const method = formData._id ? 'put' : 'post';
            const url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/${formData._id || ''}`;
            const response = await axios[method](url, formData);
            if (!response.data.success) throw new Error(response.data.message || 'Save failed');
            return response.data;
        },
        onSuccess: (data, variables) => {
            showSuccess(variables._id ? successMessage.update ?? t('Update successful') : successMessage.create ?? t('Create successful'));
            // Invalidate all queries for this endpoint (refreshes list)
            queryClient.invalidateQueries({ queryKey: [endpoint] });
            // Clear foreign key cache if needed
            foreignKeys?.forEach(({ endpoint, displayField }) => {
                clearDropdownCache(endpoint, displayField);
            });
        },
        onError: (error: any, variables) => {
            showError(variables._id ? errorMessage.update ?? t('Update failed') : errorMessage.create ?? t('Create failed'));
            console.error('Save error:', error);
        }
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/${id}`;
            const response = await axios.delete(url);
            if (!response.data.success) throw new Error(response.data.message || 'Delete failed');
            return response.data;
        },
        onSuccess: () => {
            showSuccess(successMessage.delete ?? t('Delete successful'));
            queryClient.invalidateQueries({ queryKey: [endpoint] });
            foreignKeys?.forEach(({ endpoint, displayField }) => {
                clearDropdownCache(endpoint, displayField);
            });
        },
        onError: (error: any) => {
            showError(errorMessage.delete ?? t('Delete failed'));
            console.error('Delete error:', error);
        }
    });

    return {
        data: data?.data || [],
        loading: isLoading,
        totalRecords: data?.total || 0,
        error,
        refetch, // For manual refresh if needed
        saveData: saveMutation.mutateAsync,
        deleteData: deleteMutation.mutateAsync,
        saving: saveMutation.isPending,
        deleting: deleteMutation.isPending
    };
}
