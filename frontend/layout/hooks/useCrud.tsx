'use client';

import React, { useState } from 'react';
import axios from 'axios';
import { Toast } from 'primereact/toast';
import { useTranslation } from 'react-i18next';
import { useToast } from './useToast';

import { useForeignKey } from '../context/foreignkeycontext';
import { Dropdown } from 'primereact/dropdown';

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
    foreignKeys?:
        | {
              key: string;
              endpoint: string;
              displayField: string;
          }[]
        | undefined;
}

export function useCrud<T extends Record<string, any>>({ label, endpoint, toastRef = { current: null }, successMessage = {}, errorMessage = {}, foreignKeys }: useCrudOptions) {
    const { t } = useTranslation();
    const [data, setData] = useState<T[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const { showSuccess, showError } = useToast({ toastRef, t });
    const { dropdownMap, fetchDropdown } = useForeignKey();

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
                let finalForeignKeys: { key: string; endpoint: string; displayField: string }[] | undefined = foreignKeys;
                if (!finalForeignKeys || finalForeignKeys.length === 0) {
                    const sample = response.data.data[0];
                    if (sample) {
                        finalForeignKeys = Object.keys(sample)
                            .filter((key) => key.endsWith('_id') && key !== '_id')
                            .map((key) => ({
                                key,
                                endpoint: key.replace('_id', 's'),
                                displayField: key.replace('_id', '_display') // Default display field, can be customized
                            }));
                    }
                    if (!finalForeignKeys || finalForeignKeys.length === 0) {
                        setData(response.data.data);
                        setTotalRecords(response.data.total);
                        return;
                    }
                }

                const enriched: (T & Record<string, any>)[] = [...response.data.data];
                await Promise.all(
                    finalForeignKeys.map(async ({ endpoint, displayField }) => {
                        await fetchDropdown(endpoint, displayField);
                    })
                );
                const finalData = enriched.map((item) => {
                    const clone = { ...item };
                    for (const { key, endpoint } of finalForeignKeys) {
                        const map = dropdownMap[endpoint];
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
