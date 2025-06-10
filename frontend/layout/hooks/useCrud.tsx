'use client';

import React, { useState, useRef } from 'react';
import axios from 'axios';
import { Toast } from 'primereact/toast';
import { useTranslation } from 'react-i18next';
import { useToast } from './useToast';

import { fetchDropdownMap, clearDropdownCache } from '../utils/foreignKeyUtils';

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
}

export function useCrud<T extends Record<string, any>>({ label, endpoint, toastRef = { current: null }, successMessage = {}, errorMessage = {}, foreignKeys }: useCrudOptions) {
    const { t } = useTranslation();
    const [data, setData] = useState<T[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const { showSuccess, showError } = useToast({ toastRef, t });
    const dropdownCacheRef = useRef<Record<string, Record<string, string>>>({});

    const fetchData = async (page: number, limit: number, keywords?: Partial<T>) => {
        try {
            setLoading(true);

            let finalKeywords: Record<string, any> = { ...keywords };

            let url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}?page=${page}&limit=${limit}`;
            if (finalKeywords) {
                Object.entries(finalKeywords).forEach(([key, value]) => {
                    if (value !== undefined && value !== '') {
                        url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
                    }
                });
            }
            const response = await axios.get<ApiResponse<T>>(url);
            if (response.data.success) {
                if (!foreignKeys || foreignKeys.length === 0) {
                    setData(response.data.data);
                    setTotalRecords(response.data.total);
                    return;
                }

                const enriched: (T & Record<string, any>)[] = [...response.data.data];
                await Promise.all(
                    foreignKeys.map(async ({ endpoint, displayField }) => {
                        const cacheKey = `${endpoint}::${displayField}`;
                        if (!dropdownCacheRef.current[cacheKey]) {
                            const map = await fetchDropdownMap(endpoint, displayField);
                            dropdownCacheRef.current[cacheKey] = map;
                        }
                    })
                );
                const finalData = enriched.map((item) => {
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
                setData(finalData);
                setTotalRecords(response.data.total);
            } else {
                throw new Error(response.data.message || t('Fetch failed'));
            }
        } catch (error) {
            showError(errorMessage.read ?? t('Fetch failed'));
            console.error(`Error while fetching ${label}:`, error);
        } finally {
            setLoading(false);
        }
    };

    const saveData = async (formData: Partial<T> & { _id?: string }) => {
        try {
            const method = formData._id ? 'put' : 'post';
            const url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/${formData._id || ''}`;
            const response = await axios[method](url, formData);
            if (response.data.success) {
                showSuccess(formData._id ? successMessage.update ?? t('Update successful') : successMessage.create ?? t('Create successful'));
                foreignKeys?.forEach(({ endpoint, displayField }) => {
                    clearDropdownCache(endpoint, displayField);
                });
                return true;
            } else {
                throw new Error(response.data.message || (formData._id ? 'Update failed' : 'Create failed'));
            }
        } catch (error) {
            showError(formData._id ? errorMessage.update ?? t('Update failed') : errorMessage.create ?? t('Create failed'));
            console.error(`Error while saving ${label}:`, error);
            return false;
        }
    };

    const deleteData = async (id: string) => {
        try {
            const url = `${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/${id}`;
            const response = await axios.delete(url);
            if (response.data.success) {
                showSuccess(successMessage.delete ?? t('Delete successful'));
                foreignKeys?.forEach(({ endpoint, displayField }) => {
                    clearDropdownCache(endpoint, displayField);
                });
                return true;
            } else {
                throw new Error(response.data.message || 'Delete failed');
            }
        } catch (error) {
            showError(errorMessage.delete ?? t('Delete failed'));
            console.error(`Error while deleting ${label}:`, error);
            return false;
        }
    };

    return {
        data,
        loading,
        totalRecords,
        fetchData,
        saveData,
        deleteData
    };
}
