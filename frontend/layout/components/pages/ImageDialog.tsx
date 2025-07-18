'use client';
import React, { useEffect, useState, ChangeEvent } from 'react';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface ImageData {
    _id: string;
    image_url: string;
}

interface ImageDialogProps {
    visible: boolean;
    onHide: () => void;
    personId: string;
    latestVersion: number;
}

export default function ImageDialog({ visible, onHide, personId, latestVersion }: ImageDialogProps) {
    const [versions, setVersions] = useState<{ label: number; value: number }[]>([]);
    const [selectedVersion, setSelectedVersion] = useState<number>(latestVersion);
    const [images, setImages] = useState<ImageData[]>([]);
    const [uploading, setUploading] = useState<boolean>(false);

    // build version dropdown options
    useEffect(() => {
        const opts = Array.from({ length: latestVersion }, (_, i) => ({ label: i + 1, value: i + 1 }));
        setVersions(opts);
        setSelectedVersion(latestVersion);
    }, [latestVersion]);

    // fetch images whenever dialog opens or version changes
    useEffect(() => {
        if (!visible) return;
        axios
            .get(`${NEXT_PUBLIC_API_BASE_URL}/images`, {
                params: { person_id: personId, version: selectedVersion }
            })
            .then((res) => setImages(res.data.data))
            .catch((err) => console.error('Fetch images error', err));
    }, [visible, personId, selectedVersion]);

    // handle file uploads
    const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        const formData = new FormData();
        Array.from(files).forEach((file) => formData.append('images', file));
        setUploading(true);
        axios
            .post(`/api/images/${personId}/upload-image/`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            })
            .then(() => {
                // refetch images
                return axios.get(`${NEXT_PUBLIC_API_BASE_URL}/images`, {
                    params: { person_id: personId, version: selectedVersion }
                });
            })
            .then((res) => setImages(res.data.data))
            .catch((err) => console.error('Upload error', err))
            .finally(() => setUploading(false));
    };

    const header = (
        <div className="flex justify-between items-center">
            <h3>Images (v{selectedVersion})</h3>
        </div>
    );

    const footer = (
        <div className="flex justify-between items-center">
            <Dropdown value={selectedVersion} options={versions} onChange={(e) => setSelectedVersion(e.value)} placeholder="Select Version" className="mr-2" />
            <input type="file" multiple onChange={onFileChange} disabled={uploading} className="p-inputtext" />
        </div>
    );

    return (
        <Dialog header={header} visible={visible} style={{ width: '70vw' }} onHide={onHide} footer={footer} dismissableMask>
            <div className="grid grid-nogutter gap-4">
                {images.map((img) => (
                    <div key={img._id} className="col-3">
                        <img src={img.image_url} alt="Person" className="w-full h-auto rounded shadow" />
                    </div>
                ))}
            </div>
        </Dialog>
    );
}
