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

interface useCrudOptions<T extends Record<string, any>>{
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
    foreignKeys?: string[];
}

export function useCrud<T extends Record<string, any>>({ label, endpoint, toastRef = { current: null }, successMessage = {}, errorMessage = {}, foreignKeys = [] }: useCrudOptions<T extends Record<string, any> ? T : Record<string, any>>) {
    const { t } = useTranslation();
    const [data, setData] = useState<T[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const { showSuccess, showError } = useToast({ toastRef, t });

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
                if (!foreignKeys) {
                    setData(response.data.data);
                    setTotalRecords(response.data.total);
                } 
                // else {
                //     let enriched: (T & Record<string, any>)[] = [...response.data.data];
                //     const dropdownMap: Record<string, any[]> = {};
                //     await Promise.all(
                //         foreignKeys.map(async (key) => {
                //             const dropdownUrl = `${NEXT_PUBLIC_API_BASE_URL}/${key}/dropdown`;
                //             try {
                //                 const dropdownResponse = await axios.get(dropdownUrl);
                //                 if (dropdownResponse.data.success) {
                //                     dropdownMap[key] = dropdownResponse.data.data;
                //                 } else {
                //                     throw new Error(dropdownResponse.data.message || t('Fetch failed'));
                //                 }
                //             } catch (error) {
                //                 showError(errorMessage.read ?? t('Fetch failed'));
                //                 console.warn(`Failed to fetch ${key}/dropdown`, error);
                //             }
                //         })
                //     );
                //     enriched = enriched.map((item) => {
                //         const clone = { ...item };
                //         for (const key of foreignKeys) {
                //             const list = dropdownMap[key];
                //             if (Array.isArray(list)) {
                //                 const match = list.find((entry: any) => entry._id === item[key as keyof T]);
                //                 if (match) {
                //                     const displayKey = Object.keys(match).find((k) => k !== '_id');
                //                     if (displayKey) {
                //                         clone[`${key}_display`] = match[displayKey];
                //                     }
                //                 }
                //             }
                //         }
                //         return clone;
                //     });
                // }
                // // Safely set the enriched data (casting is safe because UI just reads from it)
                // setData(enriched as T[]);
                // setTotalRecords(response.data.total);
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
