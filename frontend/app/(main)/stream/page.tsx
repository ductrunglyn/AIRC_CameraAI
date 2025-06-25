'use client';

import axios from 'axios';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Card } from 'primereact/card';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Badge } from 'primereact/badge';
import { Button } from 'primereact/button';
import { Panel } from 'primereact/panel';
import { Message } from 'primereact/message';
import { Divider } from 'primereact/divider';
import { useTranslation } from 'react-i18next';
import { ForeignKeySelect } from '@/layout/components/pages/fields/ForeignKeySelect';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface CameraDropdownItem {
    _id: string;
    camera_display: string;
    connection_string: string;
}

export default function VideoFeed() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();

    const [selectedCamera, setSelectedCamera] = useState<CameraDropdownItem | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [videoUrl, setVideoUrl] = useState<string>('');
    const videoRef = useRef<HTMLImageElement>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | null>(null);

    // Fetch camera dropdown data
    const {
        data: cameras,
        isLoading: isCamerasLoading,
        isError: isCamerasError
    } = useQuery<CameraDropdownItem[]>({
        queryKey: ['cameras', 'dropdown'],
        queryFn: async () => {
            const res = await axios.get(`${API_BASE_URL}/cameras/dropdown`);
            return res.data.data;
        }
    });

    // useEffect(() => {
    //     // Set video URL with timestamp to prevent caching
    //     setVideoUrl(`${API_BASE_URL}/cameras/stream`);

    //     // Add a timer to check for loading status
    //     const loadingTimer = setTimeout(() => {
    //         if (isLoading) {
    //             setIsLoading(false);
    //         }
    //     }, 5000);

    //     return () => {
    //         clearTimeout(loadingTimer);
    //     };
    // }, []);

    // Xử lý lỗi tải hình ảnh
    const handleImageError = () => {
        console.error('Failed to load video feed');
        setError('Không thể tải video stream. Hãy kiểm tra console để biết thêm chi tiết.');
        setIsLoading(false);
    };

    // Thử tải lại hình ảnh khi có lỗi
    const retryLoadingImage = () => {
        setError(null);
        setIsLoading(true);
        setVideoUrl(`${API_BASE_URL}/cameras/stream?t=${new Date().getTime()}`);
        setTimeout(() => {
            setIsLoading(false);
        }, 1000);
    };

    const headerTemplate = (
        <div className="flex justify-between items-center p-3">
            <div className="flex align-items-center gap-2">
                <i className="pi pi-video text-2xl text-primary" />
                <h2 className="text-xl font-medium m-0">Security Camera</h2>
            </div>
            <div>{!error ? <Message severity="success" text="Connected" className="p-0" /> : <Message severity="error" text="Disconnected" className="p-0" />}</div>
        </div>
    );

    // const handleStart = async () => {
    //     try {
    //         const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/start`, { method: 'POST' });
    //         const data = await res.json();
    //         if (data.status === 'started') {
    //             setIsRecording(true);
    //             setConnectionStatus('connected');
    //         } else {
    //             setConnectionStatus('disconnected');
    //         }
    //     } catch (err) {
    //         console.error('Error starting recording:', err);
    //         setConnectionStatus('disconnected');
    //     }
    // };

    // const handleStop = async () => {
    //     try {
    //         const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/stop`, { method: 'POST' });
    //         const data = await res.json();
    //         if (data.status === 'stopped') {
    //             setIsRecording(false);
    //             setConnectionStatus('disconnected');
    //         }
    //     } catch (err) {
    //         console.error('Error stopping recording:', err);
    //     }
    // };

    // Fetch camera dropdown data

    // Mutations for start/stop camera
    const startCameraMutation = useMutation({
        mutationFn: async ({ camera_id, connection_string }: { camera_id: string; connection_string: string }) => {
            return axios.post(`${API_BASE_URL}/cameras/start`, { camera_id, connection_string });
        },
        onSuccess: () => {
            setIsRecording(true);
            setConnectionStatus('connected');
            setError(null);
            setVideoUrl(`${API_BASE_URL}/cameras/stream?t=${new Date().getTime()}`);
            setIsLoading(true);
        },
        onError: () => {
            setConnectionStatus('disconnected');
            setError(t('cameraStartError'));
        }
    });

    const stopCameraMutation = useMutation({
        mutationFn: async () => {
            return axios.post(`${API_BASE_URL}/cameras/stop`);
        },
        onSuccess: () => {
            setIsRecording(false);
            setConnectionStatus('disconnected');
        },
        onError: () => {
            setError(t('cameraStopError'));
        }
    });

    // Load video when camera changes
    const handleCameraChange = (camera: CameraDropdownItem | null) => {
        setSelectedCamera(camera);
        if (camera) {
            setVideoUrl(`${API_BASE_URL}/cameras/stream?camera_id=${camera._id}&t=${Date.now()}`);
            setIsLoading(true);
            setError(null);
        } else {
            setVideoUrl('');
        }
    };

    return (
        <div className="p-5 md:p-8 max-w-7xl mx-auto">
            <Panel headerTemplate={headerTemplate} className="shadow-lg">
                {/* Video Feed */}
                <div className="relative w-full aspect-video bg-bluegray-50 rounded-lg overflow-hidden border-1 border-bluegray-100">
                    {isLoading ? (
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4">
                            <ProgressSpinner strokeWidth="4" style={{ width: '50px', height: '50px' }} />
                            <div className="font-medium text-primary">Connecting...</div>
                        </div>
                    ) : error ? (
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 w-4/5 md:w-2/3">
                            <i className="pi pi-exclamation-circle text-4xl text-red-500 mb-2"></i>
                            <Message severity="error" text={error} style={{ width: '100%' }} />
                            <Button label="Thử lại" icon="pi pi-refresh" onClick={retryLoadingImage} className="mt-3 p-button-raised" />
                        </div>
                    ) : (
                        videoUrl && <img src={videoUrl} alt={t('videoFeed')} className="w-full h-full object-cover" onError={handleImageError} onLoad={() => setIsLoading(false)} />
                    )}
                </div>

                <Divider className="mt-4" />
                {/* Controls */}
                <div className="flex flex-column md:flex-row md:justify-content-between align-items-center gap-3 mt-3">
                    {/* Status */}
                    <div className="flex align-items-center gap-2">
                        <Badge value={connectionStatus === 'connected' ? 'ONLINE' : 'OFFLINE'} severity={connectionStatus === 'connected' ? 'success' : 'danger'} />
                        <span className="text-sm text-600">Status</span>
                    </div>
                    {/* Controls and Camera Dropdown */}
                    <div className="flex align-items-center gap-2">
                        {/* Camera Dropdown */}
                        <div style={{ minWidth: 250 }}>
                            <ForeignKeySelect
                                value={selectedCamera?._id}
                                onChange={(_id) => {
                                    const cam = cameras?.find((c) => c._id === _id) ?? null;
                                    handleCameraChange(cam);
                                }}
                                endpoint="cameras"
                                displayField="camera_display"
                                placeholder={t('Select Camera')}
                            />
                        </div>
                        <Button icon="pi pi-sync" label="Reload" className="p-button-outlined p-button-sm" onClick={retryLoadingImage} />
                        <Button
                            icon="pi pi-play"
                            label="Start"
                            className="p-button-outlined p-button-sm"
                            onClick={() => {
                                if (selectedCamera) {
                                    startCameraMutation.mutate({
                                        camera_id: selectedCamera._id,
                                        connection_string: selectedCamera.connection_string
                                    });
                                }
                            }}
                            disabled={!selectedCamera || startCameraMutation.isPending}
                        />
                        <Button icon="pi pi-stop" label="Stop" className="p-button-outlined p-button-sm" onClick={() => stopCameraMutation.mutate()} disabled={!selectedCamera || stopCameraMutation.isPending} />
                    </div>
                </div>
            </Panel>
        </div>
    );
}
