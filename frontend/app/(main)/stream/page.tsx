'use client';

import { useEffect, useRef, useState } from 'react';
import { Card } from 'primereact/card';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Badge } from 'primereact/badge';
import { Button } from 'primereact/button';
import { Panel } from 'primereact/panel';
import { Message } from 'primereact/message';
import { Divider } from 'primereact/divider';
import io, { Socket } from 'socket.io-client';

export default function VideoFeed() {
    const [isConnected, setIsConnected] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [videoUrl, setVideoUrl] = useState<string>('');
    const socketRef = useRef<typeof Socket | null>(null);
    const videoRef = useRef<HTMLImageElement>(null);

    useEffect(() => {
        // Set video URL with timestamp to prevent caching
        setVideoUrl(`http://localhost:5000/video_feed`);

        // Khởi tạo kết nối Socket.IO
        socketRef.current = io('http://localhost:5000', {
            transports: ['websocket'],
            reconnection: true,
            reconnectionAttempts: 5,
            reconnectionDelay: 1000
        });

        // Xử lý sự kiện kết nối
        socketRef.current.on('connect', () => {
            console.log('Connected to server');
            setIsConnected(true);
            setIsLoading(false);
        });

        // Xử lý sự kiện ngắt kết nối
        socketRef.current.on('disconnect', () => {
            console.log('Disconnected from server');
            setIsConnected(false);
        });

        // Xử lý sự kiện lỗi
        socketRef.current.on('connect_error', (error: any) => {
            console.error('Connection error:', error);
            setError('Không thể kết nối đến server');
            setIsLoading(false);
        });

        // Cleanup khi component unmount
        return () => {
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
        };
    }, []);

    // Xử lý lỗi tải hình ảnh
    const handleImageError = () => {
        console.error('Failed to load video feed');
        setError('Không thể tải video stream. Hãy kiểm tra console để biết thêm chi tiết.');
    };

    // Thử tải lại hình ảnh khi có lỗi
    const retryLoadingImage = () => {
        setError(null);
        setIsLoading(true);
        setVideoUrl(`http://localhost:5000/video_feed?t=${new Date().getTime()}`);
        setTimeout(() => {
            setIsLoading(false);
        }, 1000);
    };

    const headerTemplate = (
        <div className="flex justify-between items-center p-3">
            <div className="flex align-items-center gap-2">
                <i className="pi pi-video text-2xl text-primary" />
                <h2 className="text-xl font-medium m-0">Camera An Ninh</h2>
            </div>
            <div>
                {isConnected ? (
                    <Message severity="success" text="Đã kết nối" className="p-0" />
                ) : (
                    <Message severity="error" text="Mất kết nối" className="p-0" />
                )}
            </div>
        </div>
    );

    return (
        <div className="p-5 md:p-8 max-w-7xl mx-auto">
            <Panel headerTemplate={headerTemplate} className="shadow-lg">
                <div className="relative w-full aspect-video bg-bluegray-50 rounded-lg overflow-hidden border-1 border-bluegray-100">
                    {isLoading ? (
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4">
                            <ProgressSpinner strokeWidth="4" style={{ width: '50px', height: '50px' }} />
                            <div className="font-medium text-primary">Đang kết nối...</div>
                        </div>
                    ) : error ? (
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 w-4/5 md:w-2/3">
                            <i className="pi pi-exclamation-circle text-4xl text-red-500 mb-2"></i>
                            <Message severity="error" text={error} style={{ width: '100%' }} />
                            <Button
                                label="Thử lại"
                                icon="pi pi-refresh"
                                onClick={retryLoadingImage}
                                className="mt-3 p-button-raised"
                            />
                        </div>
                    ) : (
                        <img
                            ref={videoRef}
                            src={videoUrl}
                            alt="Video Feed"
                            className="w-full h-full object-cover"
                            onError={handleImageError}
                        />
                    )}
                </div>

                <Divider className="mt-4" />

                <div className="flex flex-column md:flex-row md:justify-content-between align-items-center gap-3 mt-3">
                    <div className="flex align-items-center gap-2">
                        <Badge value={isConnected ? "ONLINE" : "OFFLINE"} severity={isConnected ? "success" : "danger"} />
                        <span className="text-sm text-600">Status</span>
                    </div>
                    <Button
                        icon="pi pi-sync"
                        label="Tải lại"
                        className="p-button-outlined p-button-sm"
                        onClick={retryLoadingImage}
                    />
                </div>
            </Panel>
        </div>
    );
} 