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
import { TabView, TabPanel } from 'primereact/tabview';
import Webcam from 'react-webcam';
import { ProgressBar } from 'primereact/progressbar';
import { Message } from 'primereact/message';

import { DelDialog } from '@/layout/components/pages/DelDialog';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL as string;

/** face-api.js kéo theo cả TensorFlow.js — riêng nó đã làm gói của trang Person
 *  Management phình lên 14 MB ở chế độ dev, và trước đây được nạp ngay khi mở
 *  trang dù người dùng chưa chắc đã chụp ảnh. Giờ chỉ nạp khi thực sự mở hộp
 *  thoại tải ảnh lên. */
type FaceApi = typeof import('face-api.js');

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
type Direction = 'Front'|'Left'|'Right'|'Up'|'Down';
type FaceImage = { direction: Direction; image: string; captured: boolean; };

const DIRECTIONS: Direction[] = ['Front','Left','Right','Up','Down'];
const thresholds = {
  noseXOffset: 0.2,
  noseXOffsetStraight: 0.05,
  verticalUp: 0.24,
  verticalDown: 0.62,
  verticalStraightMin: 0.44,
  verticalStraightMax: 0.58,
  captureDelay: 1000
};

export default function ImageDialog({ visible, onHide, personId, latestVersion }: ImageDialogProps) {
  const [versions, setVersions] = useState<number[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number>(latestVersion || 0);
  const [images, setImages] = useState<ImageData[]>([]);
  const [busy, setBusy] = useState<boolean>(false);

  const [showUploadNewDialog, setShowUploadNewDialog] = useState(false);
  const [showUploadSelectedDialog, setShowUploadSelectedDialog] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const [showDelDialog, setShowDelDialog] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toDelete, setToDelete] = useState<{ version: number } | null>(null);

  const queryClient = useQueryClient();
  const toast = useRef<Toast>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [modelReady, setModelReady] = useState(false);
  const faceapiRef = useRef<FaceApi | null>(null);
  const loadingFaceApiRef = useRef(false);

  // Chỉ tải thư viện + trọng số mô hình khi người dùng mở hộp thoại tải ảnh.
  // Mở xong một lần thì giữ lại, lần sau không tải lại nữa.
  const needFaceApi = showUploadNewDialog || showUploadSelectedDialog;
  useEffect(() => {
    if (!needFaceApi || modelReady || loadingFaceApiRef.current) return;
    loadingFaceApiRef.current = true;
    let mounted = true;
    (async () => {
      try {
        const faceapi = await import('face-api.js');
        faceapiRef.current = faceapi;
        const MODEL_URL = '/models/face-api';
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        if (mounted) setModelReady(true);
      } catch {
        toast.current?.show({ severity:'error', summary:'FaceAPI', detail:'Failed to load face models.' });
      } finally {
        loadingFaceApiRef.current = false;
      }
    })();
    return () => { mounted = false; };
  }, [needFaceApi, modelReady]);

  useEffect(() => {
    const vers = latestVersion > 0 ? Array.from({ length: latestVersion }, (_, i) => i + 1) : [];
    setVersions(vers);
    setSelectedVersion(latestVersion || 0);
  }, [latestVersion]);

  useEffect(() => {
    if (!visible || !selectedVersion) { setImages([]); return; }
    axios
      .get(`${NEXT_PUBLIC_API_BASE_URL}/images`, {
        params: { person_id: personId, version: selectedVersion, _: Date.now() }
      })
      .then((res) => setImages((res.data?.data || []).filter((it: ImageData) => it?.image_url)))
      .catch(() => setImages([]));
  }, [visible, personId, selectedVersion]);

  const refetchImages = async (version = selectedVersion) => {
    if (!version) { setImages([]); return; }
    try {
      const res = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/images`, {
        params: { person_id: personId, version, _: Date.now() }
      });
      setImages((res.data?.data || []).filter((it: ImageData) => it?.image_url));
    } catch {
      setImages([]);
    }
  };

  const onUploadNewVersion = async (_e: FileUploadUploadEvent) => {
    const next = (Math.max(0, ...versions) || 0) + 1;
    setVersions((prev) => Array.from(new Set([...prev, next])).sort((a, b) => a - b));
    setSelectedVersion(next);
    setShowUploadNewDialog(false);
    await refetchImages(next);
    await queryClient.refetchQueries({ queryKey: ['people'] });
    toast.current?.show({ severity: 'success', summary: 'Uploaded', detail: `Created new version v${next} and uploaded images.` });
  };
  const onUploadToSelected = async (_e: FileUploadUploadEvent) => {
    setShowUploadSelectedDialog(false);
    await refetchImages(selectedVersion);
    await queryClient.refetchQueries({ queryKey: ['people'] });
    toast.current?.show({ severity: 'success', summary: 'Uploaded', detail: `Images uploaded to version v${selectedVersion}.` });
  };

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

  const dataUrlToFile = (dataUrl: string, filename: string) => {
    const [hdr, b64] = dataUrl.split(',');
    const mime = /:(.*?);/.exec(hdr)?.[1] || 'image/jpeg';
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i=0;i<bin.length;i++) u8[i] = bin.charCodeAt(i);
    return new File([u8], filename, { type: mime });
  };

  const decideDirection = (noseXOffsetRatio: number, verticalRatio: number): Direction => {
    if (Math.abs(noseXOffsetRatio) > thresholds.noseXOffset) {
      return noseXOffsetRatio < 0 ? 'Right' : 'Left';
    } else if (verticalRatio < thresholds.verticalUp) {
      return 'Up';
    } else if (verticalRatio > thresholds.verticalDown) {
      return 'Down';
    } else if (
      Math.abs(noseXOffsetRatio) <= thresholds.noseXOffsetStraight &&
      verticalRatio >= thresholds.verticalStraightMin &&
      verticalRatio <= thresholds.verticalStraightMax
    ) {
      return 'Front';
    } else {
      if (verticalRatio > thresholds.verticalStraightMax) return 'Down';
      if (verticalRatio < thresholds.verticalStraightMin) return 'Up';
      if (Math.abs(noseXOffsetRatio) > thresholds.noseXOffsetStraight) return noseXOffsetRatio < 0 ? 'Right' : 'Left';
      return 'Front';
    }
  };

  const detectAndMaybeCapture = async (
    webcam: React.RefObject<Webcam>,
    isCapturing: boolean,
    faceImages: FaceImage[],
    setFaceImages: React.Dispatch<React.SetStateAction<FaceImage[]>>,
    setCurDir: (s:string)=>void,
    lastCapture: number,
    setLastCapture: (n:number)=>void
  ) => {
    const faceapi = faceapiRef.current;
    if (!faceapi) return;
    if (!webcam.current || !webcam.current.video || webcam.current.video.readyState !== 4) return;
    const video = webcam.current.video!;
    const detections = await faceapi
      .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks();

    if (!detections?.length) { setCurDir('No face detected'); return; }

    const landmarks = detections[0].landmarks;
    const jaw = landmarks.getJawOutline();
    const nose = landmarks.getNose();
    const leftEye = landmarks.getLeftEye();
    const rightEye = landmarks.getRightEye();

    const jawLeft = jaw[0], jawRight = jaw[16], jawCenter = jaw[8];
    const leftEyeCenter = { x:(leftEye[0].x+leftEye[3].x)/2, y:(leftEye[0].y+leftEye[3].y)/2 };
    const rightEyeCenter= { x:(rightEye[0].x+rightEye[3].x)/2, y:(rightEye[0].y+rightEye[3].y)/2 };
    const noseTip = nose[6], noseTop = nose[0];

    const faceWidth = jawRight.x - jawLeft.x;
    const faceCenterX = (jawLeft.x + jawRight.x)/2;
    const noseCenterX = (noseTop.x + noseTip.x)/2;
    const noseXOffsetRatio = (noseCenterX - faceCenterX) / faceWidth;

    const eyeCenterY = (leftEyeCenter.y + rightEyeCenter.y)/2;
    const faceHeight = jawCenter.y - eyeCenterY;
    const verticalRatio = (noseTip.y - eyeCenterY) / faceHeight;

    const dir = decideDirection(noseXOffsetRatio, verticalRatio);
    setCurDir(dir);

    if (isCapturing) {
      const now = Date.now();
      if (now - lastCapture > thresholds.captureDelay) {
        const has = faceImages.some(f => f.direction === dir && f.captured);
        if (!has) {
          const shot = webcam.current.getScreenshot();
          if (shot) {
            setFaceImages(prev => prev.map(p => p.direction === dir ? ({...p, image: shot, captured: true}) : p));
            setLastCapture(now);
          }
        }
      }
    }
  };

  // ---------- NEW VERSION CAMERA ----------
  const webcamNewRef = useRef<Webcam>(null);
  const [newFaceImages, setNewFaceImages] = useState<FaceImage[]>(
    DIRECTIONS.map(d => ({ direction: d, image: '', captured: false }))
  );
  const [newCurDir, setNewCurDir] = useState<string>('Unknown');
  const [newCapturing, setNewCapturing] = useState(false);
  const [newLastCapture, setNewLastCapture] = useState(0);
  const [newProgress, setNewProgress] = useState(0);
  const newIntervalRef = useRef<NodeJS.Timeout|null>(null);
  const [newSelected, setNewSelected] = useState<Set<Direction>>(new Set());

  useEffect(() => {
    setNewProgress(Math.floor(newFaceImages.filter(i=>i.captured).length / newFaceImages.length * 100));
  }, [newFaceImages]);

  useEffect(() => {
    if (!modelReady || !showUploadNewDialog) return;
    if (newCapturing) {
      newIntervalRef.current && clearInterval(newIntervalRef.current);
      newIntervalRef.current = setInterval(() => {
        detectAndMaybeCapture(
          webcamNewRef, newCapturing, newFaceImages, setNewFaceImages,
          setNewCurDir, newLastCapture, setNewLastCapture
        );
      }, 200);
    } else {
      newIntervalRef.current && clearInterval(newIntervalRef.current);
      newIntervalRef.current = null;
    }
    return () => { newIntervalRef.current && clearInterval(newIntervalRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelReady, showUploadNewDialog, newCapturing, newFaceImages, newLastCapture]);

  // --- Auto-stop for NEW VERSION ---
  useEffect(() => {
    if (newCapturing && newFaceImages.every(i => i.captured)) {
      setNewCapturing(false);
      toast.current?.show({
        severity: 'success',
        summary: 'Completed',
        detail: 'All 5 angles captured. Auto-capture stopped.',
      });
    }
  }, [newCapturing, newFaceImages]);

  const resetNewAuto = () => {
    setNewFaceImages(DIRECTIONS.map(d => ({ direction:d, image:'', captured:false })));
    setNewProgress(0); setNewLastCapture(0); setNewCurDir('Unknown');
    setNewSelected(new Set());
  };

  const toggleNewPick = (dir: Direction) =>
    setNewSelected(prev => { const n = new Set(prev); n.has(dir) ? n.delete(dir) : n.add(dir); return n; });
  const clearNewSelected = () =>
    setNewFaceImages(prev => prev.map(p => newSelected.has(p.direction) ? ({...p, image:'', captured:false}) : p));
  const clearNewAll = () => resetNewAuto();

  const uploadAutoAsNewVersion = async () => {
    const files = newFaceImages.filter(i=>i.captured).map((i,idx)=>dataUrlToFile(i.image, `auto_${i.direction}_${idx+1}.jpg`));
    if (files.length === 0) { toast.current?.show({severity:'info', summary:'Empty', detail:'No images to upload.'}); return; }
    try {
      const form = new FormData();
      files.forEach(f => form.append('images', f));
      await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/images/${personId}/upload-image`, form);
      const next = (Math.max(0, ...versions) || 0) + 1;
      setVersions(prev => Array.from(new Set([...prev, next])).sort((a,b)=>a-b));
      setSelectedVersion(next);
      setShowUploadNewDialog(false);
      await refetchImages(next);
      await queryClient.refetchQueries({ queryKey: ['people'] });
      toast.current?.show({ severity:'success', summary:'Uploaded', detail:`Created v${next} & uploaded ${files.length} image(s).` });
      resetNewAuto(); setNewCapturing(false);
    } catch (e:any) {
      toast.current?.show({ severity:'error', summary:'Upload failed', detail: e?.message || 'Unknown error' });
    }
  };

  // ---------- SELECTED VERSION CAMERA ----------
  const webcamSelRef = useRef<Webcam>(null);
  const [selFaceImages, setSelFaceImages] = useState<FaceImage[]>(
    DIRECTIONS.map(d => ({ direction: d, image: '', captured: false }))
  );
  const [selCurDir, setSelCurDir] = useState<string>('Unknown');
  const [selCapturing, setSelCapturing] = useState(false);
  const [selLastCapture, setSelLastCapture] = useState(0);
  const [selProgress, setSelProgress] = useState(0);
  const selIntervalRef = useRef<NodeJS.Timeout|null>(null);
  const [selSelected, setSelSelected] = useState<Set<Direction>>(new Set());

  useEffect(() => {
    setSelProgress(Math.floor(selFaceImages.filter(i=>i.captured).length / selFaceImages.length * 100));
  }, [selFaceImages]);

  useEffect(() => {
    if (!modelReady || !showUploadSelectedDialog) return;
    if (selCapturing) {
      selIntervalRef.current && clearInterval(selIntervalRef.current);
      selIntervalRef.current = setInterval(() => {
        detectAndMaybeCapture(
          webcamSelRef, selCapturing, selFaceImages, setSelFaceImages,
          setSelCurDir, selLastCapture, setSelLastCapture
        );
      }, 200);
    } else {
      selIntervalRef.current && clearInterval(selIntervalRef.current);
      selIntervalRef.current = null;
    }
    return () => { selIntervalRef.current && clearInterval(selIntervalRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelReady, showUploadSelectedDialog, selCapturing, selFaceImages, selLastCapture]);

  // --- Auto-stop for SELECTED VERSION ---
  useEffect(() => {
    if (selCapturing && selFaceImages.every(i => i.captured)) {
      setSelCapturing(false);
      toast.current?.show({
        severity: 'success',
        summary: 'Completed',
        detail: 'All 5 angles captured. Auto-capture stopped.',
      });
    }
  }, [selCapturing, selFaceImages]);

  const resetSelAuto = () => {
    setSelFaceImages(DIRECTIONS.map(d => ({ direction:d, image:'', captured:false })));
    setSelProgress(0); setSelLastCapture(0); setSelCurDir('Unknown');
    setSelSelected(new Set());
  };

  const toggleSelPick = (dir: Direction) =>
    setSelSelected(prev => { const n = new Set(prev); n.has(dir) ? n.delete(dir) : n.add(dir); return n; });
  const clearSelSelected = () =>
    setSelFaceImages(prev => prev.map(p => selSelected.has(p.direction) ? ({...p, image:'', captured:false}) : p));
  const clearSelAll = () => resetSelAuto();

  const uploadAutoToSelected = async () => {
    if (!selectedVersion) { toast.current?.show({severity:'warn', summary:'Missing version', detail:'Please choose a version first.'}); return; }
    const files = selFaceImages.filter(i=>i.captured).map((i,idx)=>dataUrlToFile(i.image, `auto_${i.direction}_${idx+1}.jpg`));
    if (files.length === 0) { toast.current?.show({severity:'info', summary:'Empty', detail:'No images to upload.'}); return; }
    try {
      const form = new FormData();
      files.forEach(f => form.append('images', f));
      form.append('version', String(selectedVersion));
      await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/images/${personId}/upload-image`, form);
      setShowUploadSelectedDialog(false);
      await refetchImages(selectedVersion);
      await queryClient.refetchQueries({ queryKey: ['people'] });
      toast.current?.show({ severity:'success', summary:'Uploaded', detail:`Uploaded ${files.length} image(s) to v${selectedVersion}.` });
      resetSelAuto(); setSelCapturing(false);
    } catch (e:any) {
      toast.current?.show({ severity:'error', summary:'Upload failed', detail: e?.message || 'Unknown error' });
    }
  };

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

  const footer = (
    <div className="flex gap-2">
      <Button
        label="Upload New Version"
        icon="pi pi-plus"
        onClick={() => { resetNewAuto(); setShowUploadNewDialog(true); }}
        disabled={busy}
        className="p-button-rounded p-button-outlined"
      />
      <Button
        label="Upload to This Version"
        icon="pi pi-upload"
        onClick={() => { resetSelAuto(); setShowUploadSelectedDialog(true); }}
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
            <div className="grid">
              {images.map((img) => {
                if (!img?.image_url) return null;
                const isSelected = selectedIds.has(img._id);
                return (
                  <div key={img._id} className="col-6 sm:col-4 md:col-3 lg:col-2 p-2">
                    <div
                      className={`surface-card border-1 surface-border border-round overflow-hidden relative cursor-pointer transition-all
                      ${isSelected ? 'border-primary border-2 shadow-2' : 'hover:shadow-2'}`}
                      onClick={() => {
                        setSelectedIds(prev => {
                          const next = new Set(prev);
                          next.has(img._id) ? next.delete(img._id) : next.add(img._id);
                          return next;
                        });
                      }}
                      title="Click to select"
                    >
                      <div className="w-full" style={{ aspectRatio: '1 / 1' }}>
                        <img
                          src={img.image_url}
                          alt="Person"
                          className="w-full h-full"
                          style={{ objectFit: 'cover', display: 'block' }}
                          loading="lazy"
                        />
                      </div>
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
          )}
        </div>
      </Dialog>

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

      {/* Upload NEW VERSION */}
      <Dialog
        header="Upload Images (New Version)"
        visible={showUploadNewDialog}
        style={{ width: '52vw', maxWidth: 820 }}
        onHide={() => { setShowUploadNewDialog(false); setNewCapturing(false); }}
        dismissableMask
      >
        <TabView>
          <TabPanel header="From device">
            <FileUpload
              name="images"
              multiple
              accept="image/*"
              url={`${NEXT_PUBLIC_API_BASE_URL}/images/${personId}/upload-image`}
              chooseLabel="Browse"
              cancelLabel="Remove"
              onUpload={onUploadNewVersion}
              onSelect={(e: FileUploadSelectEvent) => setSelectedFiles(e.files as File[])}
              onRemove={(e: FileUploadRemoveEvent) =>
                setSelectedFiles((prev) => prev.filter((f) => f !== e.file))
              }
              emptyTemplate={<p className="m-0">Drag & drop or click “Browse”</p>}
            />
          </TabPanel>

          <TabPanel header="From camera">
            <div className="grid">
              <div className="col-12 md:col-6">
                <div className="border-1 surface-border border-round overflow-hidden" style={{ aspectRatio: '4 / 3' }}>
                  <Webcam
                    ref={webcamNewRef}
                    audio={false}
                    screenshotFormat="image/jpeg"
                    videoConstraints={{ facingMode: 'user' }}
                    className="w-full h-full"
                    style={{ objectFit: 'cover', display: 'block', transform: 'scaleX(-1)' }}
                  />
                </div>

                <div className="mt-2">
                  <Message
                    severity={newCurDir === 'No face detected' ? 'warn' : 'info'}
                    text={`Status: ${modelReady ? newCurDir : 'Loading models...'}`}
                  />
                </div>

                <div className="mt-3 flex gap-2">
                  {!newCapturing ? (
                    <Button
                      icon="pi pi-camera"
                      label="Start auto capture"
                      onClick={() => { resetNewAuto(); setNewCapturing(true); }}
                      disabled={!modelReady}
                    />
                  ) : (
                    <Button
                      icon="pi pi-stop"
                      label="Stop"
                      severity="warning"
                      onClick={() => setNewCapturing(false)}
                    />
                  )}
                </div>

                <div className="mt-3">
                  <div className="mb-2">Progress</div>
                  <ProgressBar value={newProgress} showValue />
                </div>
              </div>

              <div className="col-12 md:col-6">
                <div className="flex align-items-center justify-content-between mb-2">
                  <div className="text-sm">5 required angles</div>
                  <div className="flex gap-2">
                    <Button
                      icon="pi pi-times-circle"
                      label={`Clear selected (${newSelected.size})`}
                      outlined
                      onClick={() => { clearNewSelected(); setNewSelected(new Set()); }}
                      disabled={newCapturing || newSelected.size === 0}
                      className="p-button-sm"
                    />
                    <Button
                      icon="pi pi-trash"
                      label="Clear all"
                      severity="danger"
                      outlined
                      onClick={clearNewAll}
                      disabled={newCapturing}
                      className="p-button-sm"
                    />
                  </div>
                </div>

                <div className="grid">
                  {newFaceImages.map((f, idx) => {
                    const picked = newSelected.has(f.direction);
                    return (
                      <div key={idx} className="col-6 p-2">
                        {/* Label hướng ở bên ngoài thumbnail */}
                        <div className="mb-1 text-sm font-medium">{f.direction}</div>
                        <div
                          className={`border-1 surface-border border-round overflow-hidden relative cursor-pointer transition-all
                          ${picked ? 'border-primary border-2 shadow-2' : 'hover:shadow-2'}`}
                          style={{ aspectRatio: '1 / 1' }}
                          onClick={() => toggleNewPick(f.direction)}
                          title="Click to select/deselect"
                        >
                          {f.captured ? (
                            <img src={f.image} alt={f.direction} className="w-full h-full" style={{ objectFit:'cover', display:'block' }} />
                          ) : (
                            <div className="w-full h-full flex flex-column align-items-center justify-content-center text-500">
                              <i className="pi pi-image mb-2"></i>
                              Not captured
                            </div>
                          )}
                          {picked && (
                            <div className="absolute top-0 left-0 m-2 bg-primary border-round p-1 shadow-1">
                              <i className="pi pi-check text-white text-sm"></i>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-content-end gap-2 mt-2">
                  <Button
                    icon="pi pi-plus"
                    label="Upload as New Version"
                    severity="success"
                    onClick={uploadAutoAsNewVersion}
                    disabled={newFaceImages.filter(i=>i.captured).length===0}
                  />
                </div>
              </div>
            </div>
          </TabPanel>
        </TabView>
      </Dialog>

      {/* Upload to SELECTED VERSION */}
      <Dialog
        header={`Upload Images (Version ${selectedVersion})`}
        visible={showUploadSelectedDialog}
        style={{ width: '52vw', maxWidth: 820 }}
        onHide={() => { setShowUploadSelectedDialog(false); setSelCapturing(false); }}
        dismissableMask
      >
        <TabView>
          <TabPanel header="From device">
            <FileUpload
              name="images"
              multiple
              accept="image/*"
              url={`${NEXT_PUBLIC_API_BASE_URL}/images/${personId}/upload-image`}
              chooseLabel="Browse"
              cancelLabel="Remove"
              onBeforeUpload={(e) => {
                e.formData?.append('version', String(selectedVersion));
              }}
              onUpload={async () => {
                setShowUploadSelectedDialog(false);
                await refetchImages(selectedVersion);
                await queryClient.refetchQueries({ queryKey: ['people'] });
                toast.current?.show({
                  severity: 'success',
                  summary: 'Uploaded',
                  detail: `Images uploaded to version v${selectedVersion}.`,
                });
              }}
              emptyTemplate={<p className="m-0">Drag & drop or click “Browse”</p>}
            />
          </TabPanel>

          <TabPanel header="From camera">
            <div className="grid">
              <div className="col-12 md:col-6">
                <div className="border-1 surface-border border-round overflow-hidden" style={{ aspectRatio: '4 / 3' }}>
                  <Webcam
                    ref={webcamSelRef}
                    audio={false}
                    screenshotFormat="image/jpeg"
                    videoConstraints={{ facingMode: 'user' }}
                    className="w-full h-full"
                    style={{ objectFit: 'cover', display: 'block', transform: 'scaleX(-1)' }}
                  />
                </div>

                <div className="mt-2">
                  <Message
                    severity={selCurDir === 'No face detected' ? 'warn' : 'info'}
                    text={`Status: ${modelReady ? selCurDir : 'Loading models...'}`}
                  />
                </div>

                <div className="mt-3 flex gap-2">
                  {!selCapturing ? (
                    <Button
                      icon="pi pi-camera"
                      label="Start auto capture"
                      onClick={() => { resetSelAuto(); setSelCapturing(true); }}
                      disabled={!modelReady}
                    />
                  ) : (
                    <Button
                      icon="pi pi-stop"
                      label="Stop"
                      severity="warning"
                      onClick={() => setSelCapturing(false)}
                    />
                  )}
                </div>

                <div className="mt-3">
                  <div className="mb-2">Progress</div>
                  <ProgressBar value={selProgress} showValue />
                </div>
              </div>

              <div className="col-12 md:col-6">
                <div className="flex align-items-center justify-content-between mb-2">
                  <div className="text-sm">5 required angles</div>
                  <div className="flex gap-2">
                    <Button
                      icon="pi pi-times-circle"
                      label={`Clear selected (${selSelected.size})`}
                      outlined
                      onClick={() => { clearSelSelected(); setSelSelected(new Set()); }}
                      disabled={selCapturing || selSelected.size === 0}
                      className="p-button-sm"
                    />
                    <Button
                      icon="pi pi-trash"
                      label="Clear all"
                      severity="danger"
                      outlined
                      onClick={clearSelAll}
                      disabled={selCapturing}
                      className="p-button-sm"
                    />
                  </div>
                </div>

                <div className="grid">
                  {selFaceImages.map((f, idx) => {
                    const picked = selSelected.has(f.direction);
                    return (
                      <div key={idx} className="col-6 p-2">
                        {/* Label hướng ở bên ngoài thumbnail */}
                        <div className="mb-1 text-sm font-medium">{f.direction}</div>
                        <div
                          className={`border-1 surface-border border-round overflow-hidden relative cursor-pointer transition-all
                          ${picked ? 'border-primary border-2 shadow-2' : 'hover:shadow-2'}`}
                          style={{ aspectRatio: '1 / 1' }}
                          onClick={() => toggleSelPick(f.direction)}
                          title="Click to select/deselect"
                        >
                          {f.captured ? (
                            <img src={f.image} alt={f.direction} className="w-full h-full" style={{ objectFit:'cover', display:'block' }} />
                          ) : (
                            <div className="w-full h-full flex flex-column align-items-center justify-content-center text-500">
                              <i className="pi pi-image mb-2"></i>
                              Not captured
                            </div>
                          )}
                          {picked && (
                            <div className="absolute top-0 left-0 m-2 bg-primary border-round p-1 shadow-1">
                              <i className="pi pi-check text-white text-sm"></i>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-content-end gap-2 mt-2">
                  <Button
                    icon="pi pi-upload"
                    label={`Upload to Version ${selectedVersion}`}
                    onClick={uploadAutoToSelected}
                    disabled={selFaceImages.filter(i=>i.captured).length===0 || !selectedVersion}
                  />
                </div>
              </div>
            </div>
          </TabPanel>
        </TabView>
      </Dialog>
    </>
  );
}
