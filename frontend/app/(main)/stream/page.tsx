'use client';

import { useEffect, useRef, useState } from 'react';
import { Card } from 'primereact/card';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Badge } from 'primereact/badge';
import { Button } from 'primereact/button';
import { Panel } from 'primereact/panel';
import { Message } from 'primereact/message';
import { Divider } from 'primereact/divider';

export default function VideoFeed() {
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [videoUrl, setVideoUrl] = useState<string>('');
    const videoRef = useRef<HTMLImageElement>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | null>(null);

    const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

    useEffect(() => {
        // Set video URL with timestamp to prevent caching
        setVideoUrl(`${NEXT_PUBLIC_API_BASE_URL}/cameras/stream`);

        // Add a timer to check for loading status
        const loadingTimer = setTimeout(() => {
            if (isLoading) {
                setIsLoading(false);
            }
        }, 5000);

        return () => {
            clearTimeout(loadingTimer);
        };
    }, []);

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
        setVideoUrl(`${NEXT_PUBLIC_API_BASE_URL}/cameras/stream?t=${new Date().getTime()}`);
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

    const handleStart = async () => {
        try {
          const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/start`, { method: 'POST' });
          const data = await res.json();
          if (data.status === 'started') {
            setIsRecording(true);
            setConnectionStatus('connected');
          } else {
            setConnectionStatus('disconnected');
          }
        } catch (err) {
          console.error('Error starting recording:', err);
          setConnectionStatus('disconnected');
        }
      };
    
      const handleStop = async () => {
        try {
          const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/stop`, { method: 'POST' });
          const data = await res.json();
          if (data.status === 'stopped') {
            setIsRecording(false);
            setConnectionStatus('disconnected');
          }
        } catch (err) {
          console.error('Error stopping recording:', err);
        }
      };    

    return (
        <div className="p-5 md:p-8 max-w-7xl mx-auto">
            <Panel headerTemplate={headerTemplate} className="shadow-lg">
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
                        <img ref={videoRef} src={videoUrl} alt="Video Feed" className="w-full h-full object-cover" onError={handleImageError} onLoad={() => setIsLoading(false)} />
                    )}
                </div>

                <Divider className="mt-4" />

                <div className="flex flex-column md:flex-row md:justify-content-between align-items-center gap-3 mt-3">
                    <div className="flex align-items-center gap-2">
                    <Badge
                        value={connectionStatus === 'connected' ? 'ONLINE' : 'OFFLINE'}
                        severity={connectionStatus === 'connected' ? 'success' : 'danger'}
                    />
                        <span className="text-sm text-600">Status</span>
                    </div>
                    <div className="flex align-items-center gap-2">
                        <Button icon="pi pi-sync" label="Reload" className="p-button-outlined p-button-sm" onClick={retryLoadingImage} />
                        <Button icon="pi pi-play" label="Start" className="p-button-outlined p-button-sm" onClick={handleStart} />
                        <Button icon="pi pi-stop" label="Stop" className="p-button-outlined p-button-sm" onClick={handleStop} />
                    </div>
                </div>
            </Panel>
        </div>
    );
}
