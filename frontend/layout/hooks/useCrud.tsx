'use client';

import React, { useState } from 'react';
import axios from 'axios';
import { Toast } from 'primereact/toast';
import { useTranslation } from 'react-i18next';
import { useToast } from './useToast';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface ApiResponse<T> {
    page: number;
    limit: number;
    total: number;
    data: T[];
    success: boolean;
    message?: string;
}

interface useCrudOptions<T> {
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
}

export function useCrud<T>({ label, endpoint, toastRef = {current: null}, successMessage = {}, errorMessage = {}}: useCrudOptions<T>) {
    const { t } = useTranslation();
    const [data, setData] = useState<T[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const { showSuccess, showError } = useToast({toastRef, t});

    const fetchData = async (page: number, limit: number, keywords?: Partial<T>) => {
        try {
            setLoading(true);
            let url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}?page=${page}&limit=${limit}`;
            if (keywords) {
                Object.entries(keywords).forEach(([key, value]) => {
                    if (value !== undefined && value !== '') {
                        url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
                    }
                });
            }
            const response = await axios.get<ApiResponse<T>>(url);
            if (response.data.success) {
                setData(response.data.data);
                setTotalRecords(response.data.total);
            } else {
                throw new Error(response.data.message || 'Fetch failed');
            }
        } catch (error) {
            showError(errorMessage.read ?? 'Fetch failed');
            console.error(`Error while fetching ${label}:`, error);
        } finally {
            setLoading(false);
        }
    };

    const saveData = async (formData: Partial<T> & { _id?: string }) => {
        try{
            const method = formData._id ? 'put' : 'post';
            const url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/${formData._id || ''}`;
            const response = await axios[method](url, formData);
            if (response.data.success) {
                showSuccess(formData._id ? successMessage.update ?? 'Update successful' : successMessage.create ?? 'Create successful');
                return true;
            } else {
                throw new Error(response.data.message || (formData._id ? 'Update failed' : 'Create failed'));
            }
        }
        catch (error) {
            showError(formData._id ? errorMessage.update ?? 'Update failed' : errorMessage.create ?? 'Create failed');
            console.error(`Error while saving ${label}:`, error);
            return false;
        }
    };

    const deleteData = async (id: string) => {
        try {
            const url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/${id}`;
            const response = await axios.delete(url);
            if (response.data.success) {
                showSuccess(successMessage.delete ?? 'Delete successful');
                return true;
            } else {
                throw new Error(response.data.message || 'Delete failed');
            }
        } catch (error) {
            showError(errorMessage.delete ?? 'Delete failed');
            console.error(`Error while deleting ${label}:`, error);
            return false;
        }
    }

    return {
        data,
        loading,
        totalRecords,
        fetchData,
        saveData,
        deleteData,
    }
}

export type { useCrudOptions }
