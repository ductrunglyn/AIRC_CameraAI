'use client';

import React, { useState } from 'react';
import { FileUpload, FileUploadHandlerEvent } from 'primereact/fileupload';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { useMutation } from '@tanstack/react-query';
import axios from 'axios';
import CancelButton from '@/layout/components/CancelButton';

export type DemoRecord = {
    id: string;
    oldValue?: string;
    newValue?: string;
    value?: string;
    [key: string]: any;
};

export type DemoResponse = {
    updated: DemoRecord[];
    created: DemoRecord[];
};

const ImageUploadPage: React.FC = () => {
    const [previewUrl, setPreviewUrl] = useState<string>('');
    const [file, setFile] = useState<File | null>(null);
    const [data, setData] = useState<DemoResponse | null>(null);

    const uploadMutation = useMutation({
        mutationFn: (form: FormData) => axios.post<DemoResponse>('/api/demo', form),
        onSuccess: ({ data }) => setData(data),
        onError: (err: any) => {
            console.error(err);
            // TODO: show toast notification for error
        }
    });

    const handleUpload = (e: FileUploadHandlerEvent) => {
        const selected = e.files?.[0] as File;
        if (!selected || !selected.type.startsWith('image/')) {
            // TODO: show invalid-file error
            return;
        }
        setFile(selected);
        setPreviewUrl(URL.createObjectURL(selected));
        const formData = new FormData();
        formData.append('image', selected);
        uploadMutation.mutate(formData);
    };

    const emptyTemplate = () => (
        <div className="flex flex-col items-center justify-center h-full" style={{ minHeight: '200px' }}>
            <p className="text-gray-500">or drop files here</p>
        </div>
    );

    const exportToCsv = (records: DemoRecord[], filename: string) => {
        if (records.length === 0) return;
        const header = Object.keys(records[0]).join(',');
        const lines = records.map((r) =>
            Object.values(r)
                .map((v) => `"${v}"`)
                .join(',')
        );
        const csv = [header, ...lines].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="p-6">
            <h1 className="text-2xl font-bold mb-4">Image Upload</h1>

            <FileUpload name="image" accept=".jpg,.jpeg,.png" maxFileSize={5_000_000} customUpload auto={false} chooseLabel="Select Image" uploadHandler={handleUpload} emptyTemplate={emptyTemplate} />

            {previewUrl && (
                <div className="mt-4">
                    <h2 className="font-semibold mb-2">Preview:</h2>
                    <img src={previewUrl} alt="Selected preview" className="max-w-xs rounded shadow" />
                </div>
            )}

            {data && (
                <div className="mt-6">
                    <h2 className="text-xl font-semibold mb-3">Results</h2>

                    <DataTable value={data.updated} header="Updated Records" className="mb-4">
                        <Column field="id" header="ID" />
                        <Column field="oldValue" header="Old Value" />
                        <Column field="newValue" header="New Value" />
                    </DataTable>

                    {data.created.length > 0 && (
                        <>
                            <h3 className="text-lg font-semibold mb-2">New Records</h3>
                            <DataTable value={data.created}>
                                <Column field="id" header="ID" />
                                <Column field="value" header="Value" />
                            </DataTable>
                        </>
                    )}

                    <div className="flex space-x-2 mt-4">
                        <Button label="Export Changes" icon="pi pi-download" onClick={() => exportToCsv([...data.updated, ...data.created], 'changes.csv')} />
                        <Button
                            label="Export Full Dataset"
                            icon="pi pi-download"
                            onClick={() => {
                                window.location.href = '/api/demo/export-full';
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default ImageUploadPage;
