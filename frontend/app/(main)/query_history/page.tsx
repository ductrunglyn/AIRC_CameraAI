'use client';
import React, { useState, useEffect, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Toast } from 'primereact/toast';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { FilterMatchMode, FilterOperator } from 'primereact/api';
import { Tag } from 'primereact/tag';
import { Box } from '@mui/material';
import { BreadCrumb } from 'primereact/breadcrumb';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { MultiSelect } from 'primereact/multiselect';
import { Dialog } from 'primereact/dialog';
import { Slider, SliderChangeEvent } from 'primereact/slider';
import { ProgressBar } from 'primereact/progressbar';
import { Tooltip } from 'primereact/tooltip';
import { ToggleButton } from 'primereact/togglebutton';
import { Divider } from 'primereact/divider';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

// Định nghĩa các interface cho dữ liệu
interface Person {
    person_id: string;
    full_name: string;
    position: string;
    lastest_image_version: number;
    updated_at: string;
    behavior: string | null;
    timestamps: string | null;
}

interface Camera {
    camera_id: string;
    location: string;
    updated_at: string;
}

interface Video {
    _id: string;
    camera: Camera;
    start_time: string;
    end_time: string;
    video_url: string;
    person_list: Person[];
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    pages: number;
    data: Video[];
    success: boolean;
}

interface CameraApiResponse {
    page: number;
    limit: number;
    total: number;
    pages: number;
    data: Camera[];
    success: boolean;
}

interface LazyParams {
    first: number;
    rows: number;
    page?: number;
}

interface FilterValue {
    value: any;
    matchMode: FilterMatchMode;
}

interface Filters {
    [key: string]: FilterValue;
    global: FilterValue;
    'camera.location': FilterValue;
    'person_list.full_name': FilterValue;
    start_time: FilterValue;
}

interface LocationOption {
    label: string;
    value: string;
}

interface PersonOption {
    label: string;
    value: string;
}

interface CameraOption {
    label: string;
    value: string;
}

// Video Player Component
interface VideoPlayerProps {
    url: string;
    onClose: () => void;
    visible: boolean;
    videoInfo?: Video;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ url, onClose, visible, videoInfo }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const videoContainerRef = useRef<HTMLDivElement>(null);
    const [isPlaying, setIsPlaying] = useState<boolean>(false);
    const [volume, setVolume] = useState<number>(100);
    const [currentTime, setCurrentTime] = useState<number>(0);
    const [duration, setDuration] = useState<number>(0);
    const [playbackRate, setPlaybackRate] = useState<number>(1);
    const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
    const [isMuted, setIsMuted] = useState<boolean>(false);
    const [showControls, setShowControls] = useState<boolean>(true);
    const [showVolumeSlider, setShowVolumeSlider] = useState<boolean>(false);
    const [isLooping, setIsLooping] = useState<boolean>(false);
    const [showInfo, setShowInfo] = useState<boolean>(true);
    const [captureFrame, setCaptureFrame] = useState<string | null>(null);
    const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Tùy chọn tốc độ phát
    const playbackRates = [
        { label: '0.25x', value: 0.25 },
        { label: '0.5x', value: 0.5 },
        { label: '0.75x', value: 0.75 },
        { label: '1x', value: 1 },
        { label: '1.25x', value: 1.25 },
        { label: '1.5x', value: 1.5 },
        { label: '1.75x', value: 1.75 },
        { label: '2x', value: 2 }
    ];

    useEffect(() => {
        if (visible && videoRef.current) {
            videoRef.current.load();

            // Tự động focus vào video khi dialog mở
            setTimeout(() => {
                videoRef.current?.focus();
            }, 100);
        }

        // Cleanup khi component unmount
        return () => {
            if (controlsTimeoutRef.current) {
                clearTimeout(controlsTimeoutRef.current);
            }
        };
    }, [visible, url]);

    // Xử lý phím tắt
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!visible) return;

            switch (e.key) {
                case ' ': // Space
                    e.preventDefault();
                    togglePlay();
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    jumpForward();
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    jumpBackward();
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    if (videoRef.current) {
                        const newVolume = Math.min(1, videoRef.current.volume + 0.1);
                        videoRef.current.volume = newVolume;
                        setVolume(newVolume * 100);
                    }
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    if (videoRef.current) {
                        const newVolume = Math.max(0, videoRef.current.volume - 0.1);
                        videoRef.current.volume = newVolume;
                        setVolume(newVolume * 100);
                    }
                    break;
                case 'f':
                    e.preventDefault();
                    toggleFullscreen();
                    break;
                case 'm':
                    e.preventDefault();
                    toggleMute();
                    break;
                case 'i':
                    e.preventDefault();
                    setShowInfo(!showInfo);
                    break;
                case 'c':
                    e.preventDefault();
                    captureCurrentFrame();
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [visible, isPlaying, volume, showInfo]);

    // Hiển thị/ẩn controls khi di chuyển chuột
    const handleMouseMove = () => {
        setShowControls(true);

        if (controlsTimeoutRef.current) {
            clearTimeout(controlsTimeoutRef.current);
        }

        controlsTimeoutRef.current = setTimeout(() => {
            if (isPlaying) {
                setShowControls(false);
            }
        }, 3000);
    };

    const togglePlay = () => {
        if (videoRef.current) {
            if (isPlaying) {
                videoRef.current.pause();
            } else {
                videoRef.current.play();
            }
            setIsPlaying(!isPlaying);
        }
    };

    const handleVolumeChange = (e: SliderChangeEvent) => {
        const newVolume = e.value as number;
        setVolume(newVolume);
        if (videoRef.current) {
            videoRef.current.volume = newVolume / 100;
            setIsMuted(newVolume === 0);
        }
    };

    const toggleMute = () => {
        if (videoRef.current) {
            if (isMuted) {
                videoRef.current.volume = volume / 100;
                setIsMuted(false);
            } else {
                videoRef.current.volume = 0;
                setIsMuted(true);
            }
        }
    };

    const handleTimeUpdate = () => {
        if (videoRef.current) {
            setCurrentTime(videoRef.current.currentTime);
        }
    };

    const handleLoadedMetadata = () => {
        if (videoRef.current) {
            setDuration(videoRef.current.duration);
            // Đặt âm lượng ban đầu
            videoRef.current.volume = volume / 100;
        }
    };

    const handleSeek = (e: SliderChangeEvent) => {
        const newTime = e.value as number;
        if (videoRef.current) {
            videoRef.current.currentTime = newTime;
            setCurrentTime(newTime);
        }
    };

    const handlePlaybackRateChange = (e: { value: number }) => {
        setPlaybackRate(e.value);
        if (videoRef.current) {
            videoRef.current.playbackRate = e.value;
        }
    };

    const formatTime = (time: number): string => {
        const hours = Math.floor(time / 3600);
        const minutes = Math.floor((time % 3600) / 60);
        const seconds = Math.floor(time % 60);

        if (hours > 0) {
            return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
        return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    };

    const jumpForward = () => {
        if (videoRef.current) {
            videoRef.current.currentTime = Math.min(videoRef.current.duration, videoRef.current.currentTime + 10);
        }
    };

    const jumpBackward = () => {
        if (videoRef.current) {
            videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
        }
    };

    const toggleFullscreen = () => {
        if (!document.fullscreenElement && videoContainerRef.current) {
            videoContainerRef.current
                .requestFullscreen()
                .then(() => {
                    setIsFullscreen(true);
                })
                .catch((err) => {
                    console.error(`Error attempting to enable fullscreen: ${err.message}`);
                });
        } else {
            document
                .exitFullscreen()
                .then(() => {
                    setIsFullscreen(false);
                })
                .catch((err) => {
                    console.error(`Error attempting to exit fullscreen: ${err.message}`);
                });
        }
    };

    const toggleLoop = () => {
        if (videoRef.current) {
            videoRef.current.loop = !isLooping;
            setIsLooping(!isLooping);
        }
    };

    const captureCurrentFrame = () => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            const ctx = canvas.getContext('2d');

            if (ctx) {
                ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
                const dataURL = canvas.toDataURL('image/png');
                setCaptureFrame(dataURL);

                // Thông báo đã chụp khung hình
                toast.current?.show({
                    severity: 'success',
                    summary: 'Đã chụp khung hình',
                    detail: 'Khung hình đã được lưu. Bạn có thể tải xuống từ menu Info.',
                    life: 3000
                });
            }
        }
    };

    const downloadCapturedFrame = () => {
        if (captureFrame) {
            const link = document.createElement('a');
            link.href = captureFrame;
            link.download = `capture_${new Date().toISOString()}.png`;
            link.click();
        }
    };

    const toast = useRef<Toast>(null);

    // Tạo gradient cho thanh tiến trình
    const progressBarStyle = {
        height: '6px',
        borderRadius: '3px',
        background: 'linear-gradient(to right, #4CAF50, #2196F3)'
    };

    // Thông tin video
    const renderVideoInfo = () => {
        if (!videoInfo) return null;

        return (
            <div className="video-info p-3 bg-gray-100 rounded-lg mb-3" style={{ display: showInfo ? 'block' : 'none' }}>
                <h3 className="text-xl font-bold mb-2">Thông tin chi tiết</h3>

                <div className="grid">
                    <div className="col-12 md:col-6">
                        <div className="mb-2">
                            <span className="font-bold">Thời gian bắt đầu:</span> {formatDate(videoInfo.start_time)}
                        </div>
                        <div className="mb-2">
                            <span className="font-bold">Thời gian kết thúc:</span> {formatDate(videoInfo.end_time)}
                        </div>
                        <div className="mb-2">
                            <span className="font-bold">Vị trí camera:</span> {videoInfo.camera?.location || 'N/A'}
                        </div>
                        <div className="mb-2">
                            <span className="font-bold">Mã camera:</span> {videoInfo.camera?.camera_id || 'N/A'}
                        </div>
                    </div>

                    <div className="col-12 md:col-6">
                        <div className="mb-2">
                            <span className="font-bold">Người được nhận diện:</span>
                            <div className="mt-1">
                                {videoInfo.person_list && videoInfo.person_list.length > 0 ? (
                                    videoInfo.person_list.map((person, index) => (
                                        <Tag key={index} severity={person.full_name === "Unknown" ? "danger" : "success"} value={`${person.full_name} (${person.position})`} style={{ margin: '2px' }} />
                                    ))
                                ) : (
                                    <Tag severity="danger" value="Chưa xác định" />
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {captureFrame && (
                    <div className="mt-3">
                        <h4 className="font-bold mb-2">Khung hình đã chụp</h4>
                        <div className="flex align-items-center gap-3">
                            <img src={captureFrame} alt="Captured frame" style={{ maxWidth: '200px', maxHeight: '150px', objectFit: 'contain' }} />
                            <Button icon="pi pi-download" label="Tải xuống" onClick={downloadCapturedFrame} />
                        </div>
                    </div>
                )}
            </div>
        );
    };

    // Format date cho hiển thị
    const formatDate = (value: string): string => {
        return new Date(value).toLocaleString('vi-VN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    };

    return (
        <>
            <Toast ref={toast} />
            <Dialog
                header={
                    <div className="flex justify-content-between align-items-center w-full">
                        <span>Xem Video</span>
                        <div className="flex gap-2">
                            <Button
                                icon="pi pi-info-circle"
                                className={`p-button-rounded p-button-text ${showInfo ? 'p-button-success' : 'p-button-secondary'}`}
                                onClick={() => setShowInfo(!showInfo)}
                                tooltip="Hiển thị thông tin"
                                tooltipOptions={{ position: 'bottom' }}
                            />
                            <Button icon="pi pi-camera" className="p-button-rounded p-button-text p-button-secondary" onClick={captureCurrentFrame} tooltip="Chụp khung hình hiện tại" tooltipOptions={{ position: 'bottom' }} />
                        </div>
                    </div>
                }
                visible={visible}
                onHide={onClose}
                style={{ width: '90vw', maxWidth: '1400px' }}
                maximizable
                blockScroll
                closeOnEscape
                contentClassName="p-0"
                className="video-dialog"
            >
                {renderVideoInfo()}

                <div ref={videoContainerRef} className="video-container relative" onMouseMove={handleMouseMove} style={{ backgroundColor: '#000', borderRadius: '8px', overflow: 'hidden' }}>
                    <video
                        ref={videoRef}
                        onTimeUpdate={handleTimeUpdate}
                        onLoadedMetadata={handleLoadedMetadata}
                        onEnded={() => setIsPlaying(false)}
                        style={{ width: '100%', height: 'auto', maxHeight: '70vh', display: 'block' }}
                        controls={false}
                        loop={isLooping}
                        playsInline
                    >
                        <source src={url} type="video/mp4" />
                        <source src={url} type="video/avi" />
                        <source src={url} type="video/webm" />
                        Trình duyệt của bạn không hỗ trợ thẻ video.
                    </video>

                    {/* Overlay controls */}
                    <div
                        className="video-controls-overlay"
                        style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            background: 'linear-gradient(transparent, rgba(0,0,0,0.7))',
                            padding: '20px 16px 8px 16px',
                            transition: 'opacity 0.3s ease',
                            opacity: showControls ? 1 : 0,
                            pointerEvents: showControls ? 'auto' : 'none'
                        }}
                    >
                        {/* Progress bar */}
                        <div className="progress-container mb-2" style={{ cursor: 'pointer' }}>
                            <Slider value={currentTime} max={duration || 100} onChange={handleSeek} className="w-full" style={progressBarStyle} />
                        </div>

                        <div className="flex justify-content-between align-items-center">
                            {/* Left controls */}
                            <div className="flex align-items-center gap-2">
                                <Button
                                    icon="pi pi-step-backward"
                                    onClick={jumpBackward}
                                    rounded
                                    text
                                    severity="secondary"
                                    className="p-button-rounded p-button-text text-white"
                                    tooltip="Lùi 10 giây (Left Arrow)"
                                    tooltipOptions={{ position: 'top' }}
                                />
                                <Button
                                    icon={isPlaying ? 'pi pi-pause' : 'pi pi-play'}
                                    onClick={togglePlay}
                                    rounded
                                    className="p-button-rounded p-button-text text-white"
                                    tooltip={isPlaying ? 'Tạm dừng (Space)' : 'Phát (Space)'}
                                    tooltipOptions={{ position: 'top' }}
                                />
                                <Button
                                    icon="pi pi-step-forward"
                                    onClick={jumpForward}
                                    rounded
                                    text
                                    severity="secondary"
                                    className="p-button-rounded p-button-text text-white"
                                    tooltip="Tới 10 giây (Right Arrow)"
                                    tooltipOptions={{ position: 'top' }}
                                />

                                <span className="text-white mx-2" style={{ minWidth: '80px' }}>
                                    {formatTime(currentTime)} / {formatTime(duration)}
                                </span>
                            </div>

                            {/* Right controls */}
                            <div className="flex align-items-center gap-2">
                                {/* Volume control */}
                                <div className="volume-control flex align-items-center relative" onMouseEnter={() => setShowVolumeSlider(true)} onMouseLeave={() => setShowVolumeSlider(false)}>
                                    <Button
                                        icon={isMuted ? 'pi pi-volume-off' : volume > 50 ? 'pi pi-volume-up' : 'pi pi-volume-down'}
                                        onClick={toggleMute}
                                        rounded
                                        text
                                        className="p-button-rounded p-button-text text-white"
                                        tooltip="Tắt/Bật âm thanh (M)"
                                        tooltipOptions={{ position: 'top' }}
                                    />

                                    {/* Volume slider */}
                                    <div
                                        className="volume-slider"
                                        style={{
                                            position: 'absolute',
                                            bottom: '40px',
                                            left: '0',
                                            width: '40px',
                                            height: '120px',
                                            background: 'rgba(0,0,0,0.7)',
                                            borderRadius: '8px',
                                            padding: '10px 0',
                                            display: showVolumeSlider ? 'flex' : 'none',
                                            flexDirection: 'column',
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}
                                    >
                                        <Slider value={volume} onChange={handleVolumeChange} orientation="vertical" style={{ height: '100px' }} />
                                    </div>
                                </div>

                                <Dropdown value={playbackRate} options={playbackRates} onChange={handlePlaybackRateChange} placeholder="Tốc độ" className="p-dropdown-sm" style={{ width: '80px', backgroundColor: 'rgba(255,255,255,0.2)' }} />

                                <Button
                                    icon={isLooping ? 'pi pi-sync' : 'pi pi-replay'}
                                    onClick={toggleLoop}
                                    rounded
                                    text
                                    className={`p-button-rounded p-button-text ${isLooping ? 'text-green-500' : 'text-white'}`}
                                    tooltip={isLooping ? 'Tắt lặp lại' : 'Bật lặp lại'}
                                    tooltipOptions={{ position: 'top' }}
                                />

                                <Button
                                    icon={isFullscreen ? 'pi pi-window-minimize' : 'pi pi-window-maximize'}
                                    onClick={toggleFullscreen}
                                    rounded
                                    text
                                    className="p-button-rounded p-button-text text-white"
                                    tooltip={isFullscreen ? 'Thoát toàn màn hình (F)' : 'Toàn màn hình (F)'}
                                    tooltipOptions={{ position: 'top' }}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-3 bg-gray-100 rounded-lg mt-3">
                    <div className="flex justify-content-between align-items-center">
                        <div className="text-sm text-gray-600">Phím tắt: Space (Phát/Tạm dừng), F (Toàn màn hình), M (Tắt tiếng), ← → (Tua lùi/tới 10s), ↑ ↓ (Tăng/giảm âm lượng), I (Hiện/ẩn thông tin), C (Chụp khung hình)</div>
                    </div>
                </div>
            </Dialog>
        </>
    );
};

// Component chính cho EventDataTable
const EventDataTable: React.FC = () => {
    const [videos, setVideos] = useState<Video[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [globalFilterValue, setGlobalFilterValue] = useState<string>('');
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const [lazyParams, setLazyParams] = useState<LazyParams>({
        first: 0,
        rows: 10,
        page: 0
    });

    // Video dialog state
    const [videoDialogVisible, setVideoDialogVisible] = useState<boolean>(false);
    const [selectedVideo, setSelectedVideo] = useState<{ url: string; video: Video | null }>({
        url: '',
        video: null
    });

    // Các state cho bộ lọc
    const [locations, setLocations] = useState<LocationOption[]>([]);
    const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
    const [cameras, setCameras] = useState<CameraOption[]>([]);
    const [selectedCamera, setSelectedCamera] = useState<string | null>(null);
    const [nameFilter, setNameFilter] = useState<string>('');
    const [personIdFilter, setPersonIdFilter] = useState<string>('');
    const [startTimeFilter, setStartTimeFilter] = useState<Date | null>(null);
    const [endTimeFilter, setEndTimeFilter] = useState<Date | null>(null);

    const toast = useRef<Toast>(null);
    const [filters, setFilters] = useState<Filters>({
        global: { value: null, matchMode: FilterMatchMode.CONTAINS },
        'camera.location': { value: null, matchMode: FilterMatchMode.STARTS_WITH },
        'person_list.full_name': { value: null, matchMode: FilterMatchMode.CONTAINS },
        start_time: { value: null, matchMode: FilterMatchMode.DATE_IS }
    } as Filters);

    // Mở dialog xem video
    const openVideoDialog = (url: string, video: Video) => {
        setSelectedVideo({
            url,
            video
        });
        setVideoDialogVisible(true);
    };

    // Đóng dialog xem video
    const closeVideoDialog = () => {
        setVideoDialogVisible(false);
    };

    // Fetch dữ liệu từ API
    const fetchData = async (): Promise<void> => {
        try {
            setLoading(true);

            // Xây dựng query params
            let queryParams = new URLSearchParams();
            queryParams.append('page', String((lazyParams.page ?? 0) + 1));
            queryParams.append('limit', String(lazyParams.rows));

            // Thêm các bộ lọc vào query
            if (selectedCamera) {
                queryParams.append('camera_id', selectedCamera);
            }

            if (selectedLocation) {
                queryParams.append('location', selectedLocation);
            }

            if (nameFilter) {
                queryParams.append('full_name', nameFilter);
            }
            
            if (personIdFilter) {
                queryParams.append('person_id', personIdFilter);
            }
            
            if (startTimeFilter) {
                queryParams.append('start_time', startTimeFilter.toISOString());
            }
            
            if (endTimeFilter) {
                queryParams.append('end_time', endTimeFilter.toISOString());
            }

            // Thêm global filter nếu có
            if (globalFilterValue) {
                queryParams.append('q', globalFilterValue);
            }

            const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/videos?${queryParams.toString()}`);

            if (!response.ok) {
                throw new Error('Lỗi khi tải dữ liệu');
            }

            const data: ApiResponse = await response.json();

            if (data.success) {
                setVideos(data.data);
                setTotalRecords(data.total);

                // Cập nhật danh sách địa điểm duy nhất
                const uniqueLocations = Array.from(new Set(data.data.map((item) => item.camera?.location).filter(Boolean)))
                    .map((location) => ({ label: location, value: location }));
                setLocations(uniqueLocations);

                // Cập nhật danh sách camera duy nhất
                const uniqueCameras = Array.from(new Set(data.data.map((item) => item.camera?.camera_id).filter(Boolean)))
                    .map((cameraId) => ({ label: cameraId, value: cameraId }));
                setCameras(uniqueCameras);
            } else {
                throw new Error('Không thể tải dữ liệu');
            }
        } catch (error) {
            if (toast.current) {
                toast.current.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: (error as Error).message,
                    life: 3000
                });
            }
            console.error('Error fetching data:', error);
        } finally {
            setLoading(false);
        }
    };

    // Gọi API khi component mount hoặc khi tham số lazy thay đổi
    useEffect(() => {
        fetchData();
    }, [lazyParams]);

    // Xử lý thay đổi trang
    const onPage = (event: LazyParams): void => {
        setLazyParams(event);
    };

    const onGlobalFilterChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
        const value = e.target.value;
        setGlobalFilterValue(value);
    };

    // Create a proper FilterMap type to handle the issue
    interface FilterMap {
        global: FilterValue;
        'camera.location': FilterValue;
        'person_list.full_name': FilterValue;
        start_time: FilterValue;
        [key: string]: FilterValue;
    }

    // Update the clearFilter function
    const clearFilter = (): void => {
        // Reset tất cả các bộ lọc về giá trị mặc định
        const _filters: FilterMap = {
            global: { value: null, matchMode: FilterMatchMode.CONTAINS },
            'camera.location': { value: null, matchMode: FilterMatchMode.STARTS_WITH },
            'person_list.full_name': { value: null, matchMode: FilterMatchMode.CONTAINS },
            start_time: { value: null, matchMode: FilterMatchMode.DATE_IS }
        };

        setFilters(_filters as Filters);
        setGlobalFilterValue('');
        setSelectedLocation(null);
        setSelectedCamera(null);
        setNameFilter('');
        setPersonIdFilter('');
        setStartTimeFilter(null);
        setEndTimeFilter(null);

        // Fetch lại dữ liệu sau khi xóa bộ lọc
        fetchData();
    };

    // Format date for display
    const formatDate = (value: string): string => {
        return new Date(value).toLocaleString('vi-VN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    };

    // Format person names for display
    const formatPersons = (persons: Person[]): JSX.Element => {
        if (!persons || persons.length === 0) {
            return <Tag severity="danger" value="Chưa xác định" />;
        }

        return (
            <div>
                {persons.map((person, index) => (
                    <Tag
                        key={index}
                        severity={person.full_name === "Unknown" ? "danger" : "success"}
                        value={`${person.full_name}`}
                        style={{ margin: '2px' }}
                    />
                ))}
            </div>
        );
    };

    // Format camera location for display
    const formatCameraLocation = (camera: Camera | undefined): string => {
        return camera ? camera.location : 'N/A';
    };

    // Format camera ID for display
    const formatCameraId = (camera: Camera | undefined): string => {
        return camera ? camera.camera_id : 'N/A';
    };

    // Format video info for display
    const formatVideo = (video: Video): JSX.Element => {
        return <Button label="Xem video" icon="pi pi-video" className="p-button-sm" onClick={() => openVideoDialog(video.video_url, video)} />;
    };

    // Duration calculation
    const formatDuration = (startTime: string, endTime: string): string => {
        const start = new Date(startTime).getTime();
        const end = new Date(endTime).getTime();
        const durationMs = end - start;
        const seconds = Math.floor(durationMs / 1000);
        return `${seconds} giây`;
    };

    // Component bộ lọc
    const FilterBar = (): JSX.Element => {
        const [localNameFilter, setLocalNameFilter] = useState<string>(nameFilter);
        const [localPersonIdFilter, setLocalPersonIdFilter] = useState<string>(personIdFilter);
        const [localGlobalFilter, setLocalGlobalFilter] = useState<string>(globalFilterValue);
        const [localStartTime, setLocalStartTime] = useState<Date | null>(startTimeFilter);
        const [localEndTime, setLocalEndTime] = useState<Date | null>(endTimeFilter);

        // Update local filters when parent filters change
        useEffect(() => {
            setLocalNameFilter(nameFilter);
            setLocalPersonIdFilter(personIdFilter);
            setLocalGlobalFilter(globalFilterValue);
            setLocalStartTime(startTimeFilter);
            setLocalEndTime(endTimeFilter);
        }, [nameFilter, personIdFilter, globalFilterValue, startTimeFilter, endTimeFilter]);

        const handleNameFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            setLocalNameFilter(e.target.value);
        };

        const handlePersonIdFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            setLocalPersonIdFilter(e.target.value);
        };

        const handleGlobalFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            setLocalGlobalFilter(e.target.value);
        };

        const handleNameFilterBlur = () => {
            setNameFilter(localNameFilter);
        };

        const handlePersonIdFilterBlur = () => {
            setPersonIdFilter(localPersonIdFilter);
        };

        const handleGlobalFilterBlur = () => {
            setGlobalFilterValue(localGlobalFilter);
        };

        const applyFilters = () => {
            setNameFilter(localNameFilter);
            setPersonIdFilter(localPersonIdFilter);
            setGlobalFilterValue(localGlobalFilter);
            setStartTimeFilter(localStartTime);
            setEndTimeFilter(localEndTime);
            fetchData();
        };

        const handleKeyDown = (e: React.KeyboardEvent) => {
            if (e.key === 'Enter') {
                applyFilters();
            }
        };

        return (
            <div className="mb-4 p-3 border-1 surface-border border-round">
                <div className="p-fluid grid formgrid">
                    <div className="field col-12 md:col-3">
                        <label htmlFor="location">Vị trí</label>
                        <Dropdown
                            id="location"
                            value={selectedLocation}
                            options={locations}
                            onChange={(e) => setSelectedLocation(e.value)}
                            placeholder="Chọn vị trí"
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-3">
                        <label htmlFor="camera">Camera</label>
                        <Dropdown
                            id="camera"
                            value={selectedCamera}
                            options={cameras}
                            onChange={(e) => setSelectedCamera(e.value)}
                            placeholder="Chọn camera"
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-3">
                        <label htmlFor="nameFilter">Tên người</label>
                        <InputText
                            id="nameFilter"
                            value={localNameFilter}
                            onChange={handleNameFilterChange}
                            onBlur={handleNameFilterBlur}
                            onKeyDown={handleKeyDown}
                            placeholder="Nhập tên người"
                            className="w-full"
                        />
                    </div>
{/*                     
                    <div className="field col-12 md:col-3">
                        <label htmlFor="personIdFilter">Mã người</label>
                        <InputText
                            id="personIdFilter"
                            value={localPersonIdFilter}
                            onChange={handlePersonIdFilterChange}
                            onBlur={handlePersonIdFilterBlur}
                            onKeyDown={handleKeyDown}
                            placeholder="Nhập mã người (ví dụ: PER_1)"
                            className="w-full"
                        />
                    </div> */}
                    
                    <div className="field col-12 md:col-3">
                        <label htmlFor="startDateFilter">Từ ngày</label>
                        <Calendar
                            id="startDateFilter"
                            value={localStartTime}
                            onChange={(e) => setLocalStartTime(e.value as Date)}
                            showTime
                            hourFormat="24"
                            dateFormat="dd/mm/yy"
                            placeholder="Chọn ngày bắt đầu"
                            className="w-full"
                        />
                    </div>
                    
                    <div className="field col-12 md:col-3">
                        <label htmlFor="endDateFilter">Đến ngày</label>
                        <Calendar
                            id="endDateFilter"
                            value={localEndTime}
                            onChange={(e) => setLocalEndTime(e.value as Date)}
                            showTime
                            hourFormat="24"
                            dateFormat="dd/mm/yy"
                            placeholder="Chọn ngày kết thúc"
                            className="w-full"
                            minDate={localStartTime || undefined}
                        />
                    </div>

                    {/* <div className="field col-12 md:col-3">
                        <label htmlFor="globalFilter">Tìm kiếm</label>
                        <span className="p-input-icon-left w-full">
                            <i className="pi pi-search" />
                            <InputText
                                id="globalFilter"
                                value={localGlobalFilter}
                                onChange={handleGlobalFilterChange}
                                onBlur={handleGlobalFilterBlur}
                                onKeyDown={handleKeyDown}
                                placeholder="Tìm kiếm..."
                                className="w-full"
                            />
                        </span>
                    </div> */}
                </div>

                <div className="flex justify-content-end mt-3">
                    <Button label="Xóa bộ lọc" icon="pi pi-filter-slash" className="p-button-outlined mr-2" onClick={clearFilter} />
                    <Button label="Áp dụng" icon="pi pi-search" onClick={applyFilters} />
                </div>
            </div>
        );
    };

    return (
        <div>
            <Toast ref={toast} />

            <FilterBar />

            <DataTable
                value={videos}
                lazy
                paginator
                rows={lazyParams.rows}
                totalRecords={totalRecords}
                first={lazyParams.first}
                onPage={onPage}
                rowsPerPageOptions={[5, 10, 25, 50]}
                dataKey="_id"
                filters={filters}
                filterDisplay="menu"
                loading={loading}
                globalFilterFields={['camera.location', 'camera.camera_id', 'person_list.full_name', 'start_time']}
                emptyMessage="Không tìm thấy dữ liệu"
                responsiveLayout="scroll"
                rowHover
                stripedRows
                className="p-datatable-gridlines"
            >
                <Column field="camera.location" header="Vị trí Camera" body={(rowData: Video) => formatCameraLocation(rowData.camera)} filter filterPlaceholder="Tìm theo vị trí" style={{ minWidth: '12rem' }} />
                <Column field="camera.camera_id" header="Mã Camera" body={(rowData: Video) => formatCameraId(rowData.camera)} filter filterPlaceholder="Tìm theo mã" style={{ minWidth: '10rem' }} />
                <Column field="person_list" header="Người được nhận diện" body={(rowData: Video) => formatPersons(rowData.person_list)} filter filterField="person_list.full_name" filterPlaceholder="Tìm theo tên" style={{ minWidth: '12rem' }} />
                <Column field="start_time" header="Thời gian bắt đầu" dataType="date" body={(rowData: Video) => formatDate(rowData.start_time)} filter filterPlaceholder="Tìm theo ngày" style={{ minWidth: '12rem' }} />
                <Column header="Thời lượng" body={(rowData: Video) => formatDuration(rowData.start_time, rowData.end_time)} style={{ minWidth: '8rem' }} />
                <Column header="Video" body={(rowData: Video) => formatVideo(rowData)} style={{ minWidth: '8rem' }} />
            </DataTable>

            {/* Video Player Dialog */}
            <VideoPlayer url={selectedVideo.url} visible={videoDialogVisible} onClose={closeVideoDialog} videoInfo={selectedVideo.video || undefined} />
        </div>
    );
};

// Component Page chính
const Page: React.FC = () => {
    const breadcrumbHome = { icon: 'pi pi-home', to: '/' };
    const breadcrumbItems = [{ label: 'Lịch sử và truy vấn' }];

    return (
        <div className="layout-main">
            <BreadCrumb home={breadcrumbHome} model={breadcrumbItems} style={{ marginBottom: '8px' }} />

            <div className="card" style={{ paddingTop: '10px' }}>
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        gap: 2,
                        alignItems: 'center',
                        textAlign: { xs: 'center', sm: 'left' }
                    }}
                >
                    <div className="pi pi-question-circle" style={{ fontSize: '2.5rem' }}></div>
                    <h2>Truy vấn và thống kê lịch sử</h2>
                </Box>
                <EventDataTable />
            </div>
        </div>
    );
};

export default Page;

