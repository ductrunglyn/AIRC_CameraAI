'use client';
import React, { useEffect, useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { Button } from 'primereact/button';
import { FileUpload, FileUploadSelectEvent, FileUploadRemoveEvent, FileUploadUploadEvent } from 'primereact/fileupload';
import axios from 'axios';
import { useQueryClient } from '@tanstack/react-query';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface ImageData {
    _id: string;
    public_id: string;
    image_url: string;
}

interface ImageDialogProps {
    visible: boolean;
    onHide: () => void;
    personId: string;
    latestVersion: number;
}

export default function ImageDialog({ visible, onHide, personId, latestVersion }: ImageDialogProps) {
    const [versions, setVersions] = useState<number[]>([]);
    const [selectedVersion, setSelectedVersion] = useState<number>(latestVersion);
    const [images, setImages] = useState<ImageData[]>([]);
    const [showUploadDialog, setShowUploadDialog] = useState<boolean>(false);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [uploading, setUploading] = useState<boolean>(false);
    const queryClient = useQueryClient();

    // build version dropdown options
    useEffect(() => {
        const vers = Array.from({ length: latestVersion }, (_, i) => i + 1);
        setVersions(vers);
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

    const customUploadHandler = async (event: FileUploadUploadEvent) => {
        setVersions((prev) => [...prev, selectedVersion + 1]);
        setSelectedVersion(selectedVersion + 1); // increment version for new upload
        setShowUploadDialog(false);
        await queryClient.refetchQueries({
            queryKey: ['people']
        });
    };

    // Dialog header with title + version dropdown
    const header = (
        <div className="flex justify-between items-center p-3 border-b">
            <div className="flex items-center">
                <h3>
                    <span className="mt-1 mr-3">Images</span>
                    <Dropdown value={selectedVersion} options={versions.map((v) => ({ label: `v${v}`, value: v }))} onChange={(e) => setSelectedVersion(e.value as number)} placeholder="Version" className="w-24" />
                </h3>
            </div>
        </div>
    );

    // Dialog footer with add/upload button at bottom-right
    const footer = (
        <div>
            <Button label="Upload" icon="pi pi-plus" onClick={() => setShowUploadDialog(true)} disabled={uploading} className="p-button-rounded p-button-outlined" />
        </div>
    );

    return (
        <>
            <Dialog header={header} visible={visible} style={{ width: '70vw', height: '70vh' }} contentClassName="p-0" onHide={onHide} footer={footer} dismissableMask>
                <div className="h-full overflow-x-auto whitespace-nowrap p-4">
                    {images.map((img) => (
                        <img key={img._id} src={img.image_url} alt="Person" className="inline-block h-full max-h-[60vh] mr-4 rounded shadow cursor-pointer" />
                    ))}
                </div>
            </Dialog>

            {/* Nested Upload Dialog */}
            <Dialog header="Upload Images" visible={showUploadDialog} style={{ width: '40vw', height: '50vh' }} onHide={() => setShowUploadDialog(false)} dismissableMask>
                <FileUpload
                    name="images"
                    multiple
                    accept="image/*"
                    url={`${NEXT_PUBLIC_API_BASE_URL}/images/${personId}/upload-image`}
                    chooseLabel="Browse"
                    cancelLabel="Remove"
                    onUpload={customUploadHandler}
                    onSelect={(event: FileUploadSelectEvent) => setSelectedFiles(event.files as File[])}
                    onRemove={(event: FileUploadRemoveEvent) => setSelectedFiles((prev) => prev.filter((f) => f !== event.file))}
                    emptyTemplate={<p className="m-0">Drag and drop files here or click “Browse”</p>}
                />
            </Dialog>
        </>
    );
}
