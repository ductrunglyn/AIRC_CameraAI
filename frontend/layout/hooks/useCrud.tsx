import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useToast } from './useToast';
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
    sql?: string; // <-- add
}

export function useCrud<T extends Record<string, any>>({ endpoint, toastRef = { current: null }, successMessage = {}, errorMessage = {}, foreignKeys, page, limit, keywords = {}, sql }: useCrudOptions) {
    const { t } = useTranslation();
    const { showSuccess, showError } = useToast({ toastRef, t });
    const queryClient = useQueryClient();

    const enrichForeignKeys = (data: T[]) => {
        // Foreign key enrichment (if needed)
        if (foreignKeys && foreignKeys.length > 0) {
            data = data.map((item) => {
                const clone = { ...item };
                for (const { key, endpoint, displayField } of foreignKeys) {
                    if (clone[displayField]) continue;
                    const cacheKey = [endpoint, displayField, 'dropdown'];
                    // Get the dropdown data from React Query cache
                    const dropdownData = queryClient.getQueryData(cacheKey) as { map: Record<string, string> } | undefined;
                    const id = item[key];
                    if (dropdownData && id && dropdownData.map[id]) {
                        (clone as Record<string, any>)[`${displayField}`] = dropdownData.map[id];
                    } else if (id) {
                        // Optional: fallback to showing raw ID if not found
                        (clone as Record<string, any>)[`${displayField}`] = id;
                    }
                }
                return clone;
            });
        }
        return data;
    }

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

        const enrichedData = enrichForeignKeys(response.data.data);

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
                queryClient.invalidateQueries({ queryKey: [endpoint, displayField, 'dropdown'] });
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
                queryClient.invalidateQueries({ queryKey: [endpoint, displayField, 'dropdown'] });
            });
        },
        onError: (error: any) => {
            showError(errorMessage.delete ?? t('Delete failed'));
            console.error('Delete error:', error);
        }
    });

    const fetchBySQL = async (): Promise<{ data: T[]; total: number }> => {
        if (!sql) {
            return fetchEntityList(); // Fallback to normal fetch if no SQL
        }
        let url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/advanced?page=${page}&limit=${limit}`;
        url += `&sql=${encodeURIComponent(sql as string)}`;
        const response = await axios.get<ApiResponse<T>>(url);
 
        if (!response.data.success) {
            throw new Error(response.data.message || t('Fetch failed'));
        }

        const enrichedData = enrichForeignKeys(response.data.data);
        console.log('SQL Fetch Response:', enrichedData);

        return {
            data: enrichedData,
            total: response.data.total
        };
    };

    // --- React Query for main entity list ---
    const { data: sqlData, refetch: refetchBySQL } = useQuery({
        queryKey: [endpoint, page, limit, sql], // Query is unique per param set
        queryFn: fetchBySQL,
        placeholderData: (prev) => prev,
        staleTime: 3 * 60 * 1000 // 3 min
    });

    return {
        data: (sql? sqlData?.data : data?.data) || [],
        loading: isLoading,
        totalRecords: (sql? sqlData?.total : data?.total) || 0,
        error,
        refetch, // For manual refresh if needed
        saveData: saveMutation.mutateAsync,
        deleteData: deleteMutation.mutateAsync,
        saving: saveMutation.isPending,
        deleting: deleteMutation.isPending
    };
}
