'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { Button } from 'primereact/button';
import {
  FileUpload,
  FileUploadSelectEvent,
  FileUploadRemoveEvent,
  FileUploadUploadEvent
} from 'primereact/fileupload';
import axios from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { Toast } from 'primereact/toast';

import { DelDialog } from '@/layout/components/pages/DelDialog';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL as string;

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
  const [selectedVersion, setSelectedVersion] = useState<number>(latestVersion || 0);
  const [images, setImages] = useState<ImageData[]>([]);
  const [busy, setBusy] = useState<boolean>(false);

  // Upload dialogs
  const [showUploadNewDialog, setShowUploadNewDialog] = useState(false);
  const [showUploadSelectedDialog, setShowUploadSelectedDialog] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  // Delete confirm (reuse DelDialog)
  const [showDelDialog, setShowDelDialog] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toDelete, setToDelete] = useState<{ version: number } | null>(null);

  const queryClient = useQueryClient();
  const toast = useRef<Toast>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<{open: boolean; url: string | null}>({ open:false, url:null });

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const clearSelection = () => setSelectedIds(new Set());

  // Init versions from latestVersion
  useEffect(() => {
    const vers = latestVersion > 0 ? Array.from({ length: latestVersion }, (_, i) => i + 1) : [];
    setVersions(vers);
    setSelectedVersion(latestVersion || 0);
  }, [latestVersion]);

  // Load images by version
  useEffect(() => {
    if (!visible || !selectedVersion) { setImages([]); return; }
    axios
      .get(`${NEXT_PUBLIC_API_BASE_URL}/images`, {
        params: { person_id: personId, version: selectedVersion, _: Date.now() }
      })
      .then((res) => setImages(res.data?.data || []))
      .catch(() => setImages([]));
  }, [visible, personId, selectedVersion]);

  const refetchImages = async (version = selectedVersion) => {
    if (!version) { setImages([]); return; }
    try {
      const res = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/images`, {
        params: { person_id: personId, version, _: Date.now() }
      });
      setImages(res.data?.data || []);
    } catch {
      setImages([]);
    }
  };

  // ========= Upload Handlers =========
  // 1) Upload -> create NEW version (logic cũ)
  const onUploadNewVersion = async (_e: FileUploadUploadEvent) => {
    const next = (Math.max(0, ...versions) || 0) + 1;
    setVersions((prev) => {
      const set = new Set(prev);
      set.add(next);
      return Array.from(set).sort((a, b) => a - b);
    });
    setSelectedVersion(next);
    setShowUploadNewDialog(false);
    await refetchImages(next);
    await queryClient.refetchQueries({ queryKey: ['people'] });
    toast.current?.show({ severity: 'success', summary: 'Uploaded', detail: `Created new version v${next} and uploaded images.` });
  };

  // 2) Upload -> to SELECTED version
  const onUploadToSelected = async (_e: FileUploadUploadEvent) => {
    // Không đổi versions; chỉ reload ảnh của selectedVersion
    setShowUploadSelectedDialog(false);
    await refetchImages(selectedVersion);
    await queryClient.refetchQueries({ queryKey: ['people'] });
    toast.current?.show({ severity: 'success', summary: 'Uploaded', detail: `Images uploaded to version v${selectedVersion}.` });
  };

  // ========= Delete by version =========
  const openDeleteConfirm = () => {
    if (!selectedVersion || busy) return;
    setToDelete({ version: selectedVersion });
    setShowDelDialog(true);
  };

  const doDeleteVersion = async () => {
    if (!toDelete) return;
    try {
      setDeleting(true);
      await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/images`, {
        params: { person_id: personId, version: toDelete.version },
      });
      // Không xoá version khỏi dropdown — chỉ reload ảnh cho version đó để hiển thị rỗng
      await refetchImages(toDelete.version);
      await queryClient.refetchQueries({ queryKey: ['people'] });
      toast.current?.show({ severity: 'success', summary: 'Deleted', detail: `Removed all images in version v${toDelete.version}.` });
      setShowDelDialog(false);
      setToDelete(null);
    } catch (e: any) {
      toast.current?.show({ severity: 'error', summary: 'Delete failed', detail: e?.message || 'Unknown error' });
    } finally {
      setDeleting(false);
    }
  };

  // ========= UI =========
  const header = (
    <div className="flex justify-between items-center p-3 border-b">
      <div className="flex items-center">
        <h3 className="m-0">
          <span className="mt-1 mr-3">Images</span>
          <Dropdown
            value={selectedVersion}
            options={versions.map((v) => ({ label: `Version ${v}`, value: v }))}
            onChange={(e) => setSelectedVersion(e.value as number)}
            placeholder="Version"
            className="w-24"
            disabled={busy || versions.length === 0}
          />
        </h3>
      </div>
    </div>
  );

  // Hai nút upload
  const footer = (
    <div className="flex gap-2">
      <Button
        label="Upload New Version"
        icon="pi pi-plus"
        onClick={() => setShowUploadNewDialog(true)}
        disabled={busy}
        className="p-button-rounded p-button-outlined"
      />
      <Button
        label="Upload to This Version"
        icon="pi pi-upload"
        onClick={() => setShowUploadSelectedDialog(true)}
        disabled={busy || !selectedVersion}
        className="p-button-rounded p-button-outlined"
      />
        <Button
          label="Clear All Images"
          icon="pi pi-trash"
          severity="danger"
          outlined
          onClick={openDeleteConfirm}
          disabled={busy || !selectedVersion}
          className="p-button-rounded p-button-outlined"
        />
    </div>
  );

  return (
    <>
      <Toast ref={toast} />

      <Dialog
        header={header}
        visible={visible}
        style={{ width: '70vw', height: '70vh' }}
        contentClassName="p-0"
        onHide={onHide}
        footer={footer}
        dismissableMask
      >
        <div className="p-3 h-full overflow-auto">
        {images.length === 0 ? (
            <div className="text-500">No images in this version.</div>
        ) : (
            <>
            {/* thanh trạng thái lựa chọn */}
            {selectedIds.size > 0 && (
                <div className="flex align-items-center justify-content-between mb-2 px-2">
                <span className="text-sm">{selectedIds.size} selected</span>
                <Button label="Clear selection" className="p-button-text p-button-sm" onClick={clearSelection} />
                </div>
            )}

            {/* grid thumbnail */}
            <div className="grid">
                {images.map((img) => {
                const isSelected = selectedIds.has(img._id);
                return (
                    <div key={img._id} className="col-6 sm:col-4 md:col-3 lg:col-2 p-2">
                    <div
                        className={`surface-card border-1 surface-border border-round overflow-hidden relative cursor-pointer transition-all
                        ${isSelected ? 'border-primary border-2 shadow-2' : 'hover:shadow-2'}`}
                        onClick={() => toggleSelect(img._id)}
                        onDoubleClick={() => setPreview({ open: true, url: img.image_url })}
                        title="Click to select • Double-click to preview"
                    >
                        {/* khung giữ tỉ lệ */}
                        <div className="w-full" style={{ aspectRatio: '1 / 1' }}>
                        <img
                            src={img.image_url}
                            alt="Person"
                            className="w-full h-full"
                            style={{ objectFit: 'cover', display: 'block' }}
                            loading="lazy"
                        />
                        </div>

                        {/* tick overlay khi chọn */}
                        {isSelected && (
                        <div className="absolute top-0 right-0 m-2 bg-primary border-round p-1 shadow-1">
                            <i className="pi pi-check text-white text-sm"></i>
                        </div>
                        )}
                    </div>
                    </div>
                );
                })}
            </div>
            </>
        )}
        </div>
      </Dialog>

      {/* Confirm delete dialog (reuse DelDialog) */}
      <DelDialog<{ version: number }>
        label="Image Version"
        display={showDelDialog}
        toDelete={toDelete}
        identifier="version"
        onCancel={() => { setShowDelDialog(false); setToDelete(null); }}
        onDelete={doDeleteVersion}
        deleting={deleting}
        t={(s) => s}
      />

      {/* Upload New Version */}
      <Dialog
        header="Upload Images (New Version)"
        visible={showUploadNewDialog}
        style={{ width: '40vw', height: '50vh' }}
        onHide={() => setShowUploadNewDialog(false)}
        dismissableMask
      >
        <FileUpload
          name="images"
          multiple
          accept="image/*"
          // Server sẽ tạo version mới cho person
          url={`${NEXT_PUBLIC_API_BASE_URL}/images/${personId}/upload-image`}
          chooseLabel="Browse"
          cancelLabel="Remove"
          onUpload={onUploadNewVersion}
          onSelect={(e: FileUploadSelectEvent) => setSelectedFiles(e.files as File[])}
          onRemove={(e: FileUploadRemoveEvent) =>
            setSelectedFiles((prev) => prev.filter((f) => f !== e.file))
          }
          emptyTemplate={<p className="m-0">Drag and drop files here or click “Browse”</p>}
        />
      </Dialog>

      {/* Upload to Selected Version */}
      <Dialog
        header={`Upload Images (Version ${selectedVersion})`}
        visible={showUploadSelectedDialog}
        style={{ width: '40vw', height: '50vh' }}
        onHide={() => setShowUploadSelectedDialog(false)}
        dismissableMask
        >
        <FileUpload
            name="images"
            multiple
            accept="image/*"
            url={`${NEXT_PUBLIC_API_BASE_URL}/images/${personId}/upload-image`}
            chooseLabel="Browse"
            cancelLabel="Remove"
            onBeforeUpload={(e) => {
                e.formData?.append("version", String(selectedVersion));
            }}
            onUpload={async () => {
                setShowUploadSelectedDialog(false);
                await refetchImages(selectedVersion);
                await queryClient.refetchQueries({ queryKey: ["people"] });
                toast.current?.show({
                severity: "success",
                summary: "Uploaded",
                detail: `Images uploaded to version v${selectedVersion}.`,
                });
            }}
            emptyTemplate={<p className="m-0">Drag and drop files here or click “Browse”</p>}
        />

        </Dialog>
    </>
  );
}
