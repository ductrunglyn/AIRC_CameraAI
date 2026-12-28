'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { Card } from 'primereact/card';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Badge } from 'primereact/badge';
import { Button } from 'primereact/button';
import { Message } from 'primereact/message';
import { Timeline } from 'primereact/timeline';
import { Menubar } from 'primereact/menubar';
import { Sidebar } from 'primereact/sidebar';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import ClientOnly from '@/layout/components/ClientOnly';
import ChangeLangMenu from '@/layout/components/ChangeLangMenu';
import { classNames } from 'primereact/utils';

export default function GuestPage() {
    const { t, i18n } = useTranslation();
    const [isConnected, setIsConnected] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [videoUrl, setVideoUrl] = useState<string>('');
    const [visibleSidebar, setVisibleSidebar] = useState(false);
    const [activeCamera, setActiveCamera] = useState(0);
    const [motionDetected, setMotionDetected] = useState(false);
    const [lastMotionTime, setLastMotionTime] = useState<string>(t('Unavailable'));
    const [recordingStatus, setRecordingStatus] = useState<'active' | 'inactive'>('inactive');
    const [cameraTransition, setCameraTransition] = useState(false);
    const [logs, setLogs] = useState<{ message: string; type: 'info' | 'error' | 'warning' | 'success'; timestamp: string }[]>([]);
    const [showLogs, setShowLogs] = useState(false);
    const socketRef = useRef<any>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const videoRef = useRef<HTMLImageElement>(null);
    const iframeRef = useRef<HTMLImageElement>(null);
    const [useIframeApproach, setUseIframeApproach] = useState(false);
    const router = useRouter();
    const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

    // Bật/tắt chế độ toàn màn hình cho riêng khung camera.
    //
    // Dùng Fullscreen API của trình duyệt chứ không tự phóng bằng CSS: chỉ có API
    // này mới bỏ được thanh địa chỉ và thanh tác vụ, tức mới thật sự kín màn hình
    // khi đem đi trình diễn. Tự phóng bằng CSS vẫn chừa lại phần khung trình duyệt.
    const toggleFullscreen = () => {
        const el = stageRef.current;
        if (!el) return;
        if (document.fullscreenElement) {
            document.exitFullscreen?.();
        } else {
            // Safari cũ dùng tên có tiền tố; không có thì bỏ qua chứ đừng để văng.
            const req = el.requestFullscreen ?? (el as any).webkitRequestFullscreen;
            req?.call(el).catch(() => addLog(t('Fullscreen not allowed'), 'warning'));
        }
    };

    // Lưới an toàn cho trạng thái "đang tải".
    //
    // Bộ đếm gỡ kẹt cũ nằm trong useEffect chạy một lần lúc mở trang, nên chỉ cứu
    // được lần tải đầu tiên. Đặt theo isLoading thì mỗi lần bật đều có hạn giờ —
    // kể cả khi đổi camera lần thứ mười.
    useEffect(() => {
        if (!isLoading) return;
        const hen = setTimeout(() => {
            addLog(t('Connection timeout, try another method'), 'warning');
            setIsLoading(false);
        }, 8000);
        return () => clearTimeout(hen);
    }, [isLoading]);

    useEffect(() => {
        // Người dùng bấm Esc thì trình duyệt thoát toàn màn hình mà KHÔNG gọi hàm
        // của mình, nên phải nghe sự kiện, nếu không nút sẽ hiện sai trạng thái.
        const onChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    // Custom logging function to track logs in state
    const addLog = (message: string, type: 'info' | 'error' | 'warning' | 'success' = 'info') => {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`%c[Stream][${type.toUpperCase()}] ${message}`, `color: ${type === 'error' ? '#F44336' : type === 'warning' ? '#FF9800' : type === 'success' ? '#4CAF50' : '#2196F3'}; font-weight: bold;`);

        setLogs((prevLogs) => {
            const newLogs = [...prevLogs, { message, type, timestamp }];
            // Keep only the last 20 logs
            return newLogs.slice(-20);
        });
    };

    // Function to handle camera switching with transition effect
    const handleCameraSwitch = (index: number) => {
        if (index === activeCamera) return;

        addLog(`${t('Switching to camera')} ${index + 1}`, 'info');

        // Start transition effect
        setCameraTransition(true);

        // Change camera after a short delay
        setTimeout(() => {
            setActiveCamera(index);

            // Truoc day o day gia dinh "camera 0 la camera that, con lai la anh
            // minh hoa". Gio camera nao cung dang phat that, nen phai xet dung
            // trang thai cua camera duoc chon va doi luon nguon hinh sang no.
            const cam = cameras[index];
            if (cam?.streaming) {
                setIsLoading(true);
                // Kèm dấu thời gian: quay lại camera đã xem thì địa chỉ y hệt lần
                // trước, trình duyệt coi là cùng một tài nguyên và dùng lại kết nối
                // MJPEG cũ vốn đã đóng — hình không bao giờ về.
                setVideoUrl(`${NEXT_PUBLIC_API_BASE_URL}/cameras/stream?camera_id=${cam.id}&t=${Date.now()}`);
            } else {
                setIsConnected(true);
                setIsLoading(false);
                setVideoUrl('');
            }

            // End transition effect after camera has changed
            setTimeout(() => {
                setCameraTransition(false);
            }, 300);
        }, 200);
    };

    // Danh sach camera THAT tu he thong, kem tinh trang ket noi.
    //
    // Truoc day cho nay la mot mang cung 4 phan tu voi status: 'online' co dinh —
    // 3 trong so do chi la anh JPEG tinh trong /layout/images. Vi vay camera nao
    // cung hien LIVE mau xanh du that ra khong co camera nao chay.
    //
    // /cameras/health tra ve online: true (mo duoc) | false (khong) | null (chua
    // xac dinh, AI Server khong phan hoi). null KHONG duoc to do — do la hai
    // trang thai khac nhau.
    const { data: health } = useQuery<any[]>({
        queryKey: ['guest', 'cameras', 'health'],
        queryFn: async () => (await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/cameras/health`)).data.data,
        // Moi lan kiem tra phai thu mo tung luong RTSP nen kha ton; AI Server da
        // dem ket qua 20 giay nen 60 giay mot lan la du.
        // 15 giay thay vi 60: doi camera chinh tren trang quan ly thi trang ngoai
        // phai bat kip, chu khong bat khach dung cho ca phut. AI Server tra loi ngay
        // cho camera dang quay va dem ket qua do 20 giay cho nhung camera con lai.
        refetchInterval: 15_000,
        retry: false
    });

    const cameras = useMemo(() => {
        const list = (health ?? []).map((c: any) => ({
            id: String(c._id),
            name: c.camera_display as string,
            online: c.online as boolean | null,
            // Chi camera DANG QUAY moi co hinh that de xem; cac camera khac du
            // ket noi duoc cung khong co luong nao dang phat.
            streaming: c.status_reason === 'streaming',
            isMain: Boolean(c.is_main),
            message: (c.status_message as string) || ''
        }));
        // Camera CHINH len dau, roi moi den cac camera dang phat khac. Chi xep theo
        // "dang phat" thi khong du nua: gio camera nao cung dang phat, nen thu tu
        // roi ve theo ma camera va khach vao trang lai thay camera khong phai camera chinh.
        return list.sort((a, b) => Number(b.isMain) - Number(a.isMain) || Number(b.streaming) - Number(a.streaming));
    }, [health]);

    const activeCam = cameras[activeCamera];

    // Camera chinh vua doi -> nhay ve no va doi luon nguon hinh.
    //
    // Danh sach da xep camera chinh len dau, nhung neu khach dang xem trang thi
    // chi so dang chon van giu nguyen, va khung hinh van la camera cu cho toi khi
    // bam Reload. Moc thoi gian trong dia chi la bat buoc: the <img> chi tai lai
    // khi src DOI.
    const lastMainId = useRef<string | undefined>(undefined);
    useEffect(() => {
        const main = cameras.find((c) => c.isMain);
        if (!main) return;
        if (lastMainId.current !== undefined && lastMainId.current !== main.id) {
            const idx = cameras.findIndex((c) => c.id === main.id);
            if (idx >= 0) setActiveCamera(idx);
            setIsLoading(true);
            setVideoUrl(`${NEXT_PUBLIC_API_BASE_URL}/cameras/stream?camera_id=${main.id}&t=${Date.now()}`);
        }
        lastMainId.current = main.id;
    }, [cameras]);

    /** Nhan trang thai cho mot camera: chi camera dang phat moi duoc goi la LIVE. */
    const statusBadge = (cam?: { online: boolean | null; streaming: boolean }) => {
        if (!cam) return { label: t('Unknown status'), severity: 'warning' as const };
        if (cam.streaming) return { label: 'LIVE', severity: 'success' as const };
        if (cam.online === true) return { label: t('Camera available'), severity: 'info' as const };
        if (cam.online === false) return { label: t('Camera unavailable'), severity: 'danger' as const };
        return { label: t('Unknown status'), severity: 'warning' as const };
    };

    // Features for the landing page
    const features = [
        {
            title: t('Real-time Monitoring'),
            description: t('Watch live video feed from your security camera anytime, anywhere'),
            icon: 'pi pi-video'
        },
        {
            title: t('Motion Detection'),
            description: t('Receive notifications for unusual movement detection'),
            icon: 'pi pi-exclamation-triangle'
        },
        {
            title: t('Cloud Storage'),
            description: t('Safe video storage in the cloud for anytime access'),
            icon: 'pi pi-cloud'
        },
        {
            title: t('AI Analysis'),
            description: t('Advanced AI technology for object recognition and smart alerts'),
            icon: 'pi pi-cog'
        }
    ];

    // Timeline events
    const events = [
        { status: t('Camera Connection'), date: `${t('Step')} 1`, icon: 'pi pi-video', color: '#607D8B' },
        { status: t('Configure Settings'), date: `${t('Step')} 2`, icon: 'pi pi-cog', color: '#9C27B0' },
        { status: t('Remote Monitoring'), date: `${t('Step')} 3`, icon: 'pi pi-mobile', color: '#673AB7' },
        { status: t('Receive Notifications'), date: `${t('Step')} 4`, icon: 'pi pi-bell', color: '#FF9800' }
    ];

    useEffect(() => {
        // Log initial component mount
        addLog(t('Guest camera page initialized'), 'info');

        // Initialize HTTP streaming connection
        initializeHTTPStream();

        // Add a timer to check for loading status after initial render
        const initialLoadingTimer = setTimeout(() => {
            if (isLoading) {
                addLog(t('Connection timeout, try another method'), 'warning');
                setIsLoading(false);
                // Try to check connection by forcing a reload
                if (videoRef.current) {
                    addLog(t('Retry loading video feed'), 'info');
                    const camId = cameras[activeCamera]?.id;
                    videoRef.current.src = `${NEXT_PUBLIC_API_BASE_URL}/cameras/stream` + (camId ? `?camera_id=${camId}` : '');
                }
            }
        }, 5000);

        // Simulate motion detection (for demo purposes)
        const motionInterval = setInterval(() => {
            const shouldDetectMotion = Math.random() > 0.7;
            if (shouldDetectMotion) {
                setMotionDetected(true);
                setLastMotionTime(new Date().toLocaleTimeString());
                addLog(t('Movement Detected'), 'warning');

                // Reset motion detection after 5 seconds
                setTimeout(() => {
                    setMotionDetected(false);
                }, 5000);
            }
        }, 15000);

        // Cleanup when component unmounts
        return () => {
            addLog(t('Page is being closed, resource cleaning'), 'info');
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
            clearInterval(motionInterval);
            clearTimeout(initialLoadingTimer);
        };
    }, []); // No dependencies to avoid re-running

    // Initialize HTTP streaming - uses the yield-based generator in the backend
    const initializeHTTPStream = () => {
        setIsLoading(true);
        setError(null);

        // Noi ro dang xem camera nao. Bo trong thi may chu tra khoa mac dinh (camera
        // chinh), nen bam sang camera khac van cu hien hinh camera chinh.
        const camId = cameras[activeCamera]?.id;
        const streamUrl = `${NEXT_PUBLIC_API_BASE_URL}/cameras/stream` + (camId ? `?camera_id=${camId}` : '');
        addLog(`${t('Launching the camera stream')}: ${streamUrl}`, 'info');
        setVideoUrl(streamUrl);

        // Force a manual timeout to reset loading state if it doesn't change
        setTimeout(() => {
            if (isLoading) {
                addLog(t('Out of connection time, automatically switch to backup mode'), 'warning');
                setIsLoading(false);
                // If still loading after timeout, consider switching to iframe approach
                setUseIframeApproach(true);
            }
        }, 3000);
    };

    // Xử lý lỗi tải hình ảnh
    const handleImageError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
        addLog(t('Video Streaming Error'), 'error');

        setError(t('Can not download stream videos. Check the console for more details.'));
        setIsLoading(false);
        setIsConnected(false);

        // Try an alternative approach after error
        setTimeout(() => {
            if (videoRef.current) {
                addLog(t('Try alternative loading methods'), 'info');
                // Setting the crossOrigin attribute to anonymous might help with CORS issues
                videoRef.current.crossOrigin = 'anonymous';
            }
        }, 1000);
    };

    // Thử tải lại hình ảnh khi có lỗi
    const retryLoadingImage = () => {
        setError(null);
        setIsLoading(true);
        setIsConnected(false);

        addLog(t('Trying to reconnect the feed video'), 'info');

        // Reconnect to the stream
        initializeHTTPStream();
    };

    const handleLogin = () => {
        router.push('/auth/login');
    };

    const headerTemplate = (
        <div className="flex justify-between items-center p-3">
            <div className="flex align-items-center gap-2">
                <i className="pi pi-video text-2xl text-primary" />
                <h2 className="text-xl font-medium m-0">{t('Smart Camera - Guest Mode')}</h2>
            </div>
            <div>{isConnected ? <Message severity="success" text={t('Connected')} className="p-0" /> : <Message severity="error" text={t('Connection Lost')} className="p-0" />}</div>
        </div>
    );

    // Navbar items
    const navbarItems = [
        {
            label: t('Home'),
            icon: 'pi pi-home',
            command: () => document.getElementById('hero')?.scrollIntoView({ behavior: 'smooth' })
        },
        {
            label: t('Camera'),
            icon: 'pi pi-camera',
            command: () => document.getElementById('camera-section')?.scrollIntoView({ behavior: 'smooth' })
        },
        {
            label: t('Features'),
            icon: 'pi pi-star',
            command: () => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })
        },
        {
            label: t('How it works'),
            icon: 'pi pi-info-circle',
            command: () => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })
        },
        {
            label: t('Login'),
            icon: 'pi pi-sign-in',
            command: handleLogin
        }
    ];

    // Navbar logo template
    const navbarStartTemplate = () => {
        return (
            <div className="flex align-items-center gap-2">
                <img src="/layout/images/logo_ITI.png" alt={t('Smart Camera Logo')} height="35" width="35" />
                <img src="/layout/images/image-removebg-preview.png" alt={t('Smart Camera Logo')} height="35" width="35" style={{ borderRadius: '50%' }} />
                <span className="font-bold text-xl text-900">{t('Smart Camera')}</span>
            </div>
        );
    };

    // Mobile menu button template
    const navbarEndTemplate = () => {
        return (
            <div className="flex align-items-center gap-2">
                <ChangeLangMenu buttonClassName="p-link text-600 flex align-items-center gap-2" />
                <div className="flex align-items-center md:hidden">
                    <Button icon="pi pi-bars" onClick={() => setVisibleSidebar(true)} className="p-button-rounded p-button-text" />
                </div>
            </div>
        );
    };

    // Chờ i18n nạp xong bản dịch thì mới vẽ, nếu không cả trang hiện ra bằng KHOÁ
    // dịch thô. Chốt chặn này phải nằm SAU TOÀN BỘ hook.
    //
    // Trước đây nó nằm ngay đầu hàm, tức là trước useQuery/useMemo/useEffect bên
    // dưới. i18n ở đây nạp bản dịch qua HTTP nên isInitialized ban đầu là false rồi
    // mới thành true; lần vẽ đầu chạy 17 hook, lần sau chạy 20 hook, và React ném
    // "Rendered more hooks than during the previous render" — trắng trang. Số hook
    // phải giống nhau ở mọi lần vẽ, nên mọi lối ra sớm đều phải đứng sau chúng.
    if (!i18n.isInitialized) return <div>Loading...</div>;

    return (
        <ClientOnly>
            <div className="landing-page" key={i18n.language}>
                {/* Fixed Navbar */}
                <div className="fixed top-0 left-0 w-full z-5 shadow-2 surface-0">
                    <div className="container mx-auto">
                        <Menubar model={navbarItems} start={navbarStartTemplate} end={navbarEndTemplate} className="border-none surface-0" />
                    </div>
                </div>

                {/* Mobile Sidebar */}
                <Sidebar visible={visibleSidebar} onHide={() => setVisibleSidebar(false)} className="w-18rem">
                    <div className="flex flex-column gap-3 p-3">
                        <div className="flex align-items-center gap-2 border-bottom-1 surface-border pb-3">
                            <img src="/layout/images/logo_AIRC.png" alt={t('Smart Camera Logo')} height="40" width="40" style={{ borderRadius: '50%' }} />
                            <span className="font-bold text-xl text-900">{t('Smart Camera')}</span>
                        </div>
                        {navbarItems.map((item, i) => (
                            <Button
                                key={i}
                                label={item.label}
                                icon={item.icon}
                                onClick={() => {
                                    if (item.command) item.command();
                                    setVisibleSidebar(false);
                                }}
                                className="p-button-text w-full justify-content-start"
                            />
                        ))}
                    </div>
                </Sidebar>
                {/* Hero Section */}
                <section id="hero" className="hero-section surface-0 text-center pt-8">
                    <div className="py-6 px-4 mx-auto">
                        <div className="flex flex-column md:flex-row align-items-center justify-content-between gap-5">
                            <div className="flex-1 text-left md:pl-6 hero-chu">
                                <h1 className="hero-tieu-de mb-4 text-900">
                                    {t('Smart monitoring solution')} <br />
                                    {/* <span className="text-primary">{t('thông minh')}</span> */}
                                </h1>
                                <p className="mt-0 mb-4 text-700 line-height-3 text-xl">{t('Smart security camera system with advanced AI analysis capabilities, help protect your home and business.')}</p>

                                <div className="flex gap-3 mt-5">
                                    <Button label={t('Login')} icon="pi pi-user" onClick={handleLogin} className="p-button-raised p-button-rounded" />
                                    <Button label={t('Learn More')} icon="pi pi-info-circle" className="p-button-outlined p-button-rounded" onClick={() => document.getElementById('camera-section')?.scrollIntoView({ behavior: 'smooth' })} />
                                </div>
                            </div>

                            <div className="flex-1 relative w-full">
                                {/* Khung ngắm bốn góc — cùng mô-típ với trang đăng nhập:
                                    lúc mở trang bốn góc thu vào ôm lấy ảnh như ống kính
                                    lấy nét. Đây là hiệu ứng tự chạy DUY NHẤT của trang. */}
                                <div className="khung-ngam">
                                    <span className="kn-goc kn-tt" aria-hidden="true" />
                                    <span className="kn-goc kn-tp" aria-hidden="true" />
                                    <span className="kn-goc kn-dt" aria-hidden="true" />
                                    <span className="kn-goc kn-dp" aria-hidden="true" />
                                    <div className="video-container shadow-4 border-round-md overflow-hidden">
                                        <img src="/layout/images/preview.jpg" alt={t('Camera Preview')} className="object-cover" style={{ width: '100%', height: '100%' }} />
                                        <div className="absolute bottom-0 left-0 right-0 flex justify-content-between align-items-center p-3 bg-black-alpha-50">
                                            <div className="flex align-items-center gap-2">
                                                <Badge value="DEMO" severity="info" />
                                                <span className="text-white font-medium">{t('Camera Preview')}</span>
                                            </div>
                                            <Button
                                                icon="pi pi-arrow-down"
                                                className="p-button-rounded p-button-text p-button-sm text-white"
                                                onClick={() => document.getElementById('camera-section')?.scrollIntoView({ behavior: 'smooth' })}
                                                tooltip={t('Watch live camera')}
                                                tooltipOptions={{ position: 'top' }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Camera Section */}
                <section id="camera-section" className="camera-section surface-section">
                    <div className="camera-shell">
                        <div className="text-center camera-heading">
                            <h2 className="muc-tieu-de mb-2 text-900">{t('Direct monitoring system')}</h2>
                            <p className="text-lg text-700 line-height-3 m-0 camera-subtitle">{t('Watch live camera and manage your monitoring system')}</p>
                        </div>

                        <div className="camera-body">
                            <div className="camera-body-inner">
                                {/* Camera Control Bar */}
                                {/* Logs Panel (conditionally rendered) */}
                                {showLogs && (
                                    <div className="log-panel surface-card p-3 border-round shadow-2 overflow-y-auto" style={{ maxHeight: '200px' }}>
                                        <h3 className="text-lg font-medium mb-2">{t('Operation log')}</h3>
                                        {logs.length > 0 ? (
                                            <ul className="list-none p-0 m-0">
                                                {logs.map((log, idx) => (
                                                    <li key={idx} className={`mb-1 text-sm ${log.type === 'error' ? 'text-red-500' : log.type === 'warning' ? 'text-orange-500' : log.type === 'success' ? 'text-green-500' : 'text-blue-500'}`}>
                                                        <span className="font-medium">[{log.timestamp}]</span> {log.message}
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <p className="text-500 text-sm">{t('No logs')}</p>
                                        )}
                                    </div>
                                )}

                                {/* Main Camera View */}
                                <div className="camera-stage-slot mb-3">
                                    <div ref={stageRef} className="camera-stage shadow-8 border-round-xl overflow-hidden relative">
                                        <div className={`camera-transition-overlay ${cameraTransition ? 'active' : ''}`}></div>
                                        {/* KHUNG HÌNH LUÔN ĐƯỢC DỰNG — vòng quay và báo lỗi CHỈ phủ lên trên.
                                        ĐÂY LÀ LỖI ĐÃ SỬA, 18/8/2026. Trước kia chỗ này là if-else:
                                        đang tải thì dựng vòng quay THAY CHO thẻ ảnh. Hậu quả là một
                                        vòng luẩn quẩn — bấm đổi camera đặt isLoading = true, không có
                                        thẻ ảnh thì trình duyệt không tải luồng hình, không tải thì
                                        onLoad không chạy, mà chỉ onLoad mới đặt lại isLoading = false.
                                        Kết quả: kẹt vĩnh viễn ở chữ "Connecting...".

                                        Lần mở trang đầu tiên vẫn chạy được nên rất dễ bỏ sót: lúc đó
                                        có một bộ đếm 3 giây gỡ kẹt, nhưng bộ đếm ấy nằm trong useEffect
                                        chạy đúng một lần, nên mọi lần đổi camera sau đó không còn gì cứu.

                                        Quy tắc rút ra: chỉ báo đang tải phải PHỦ LÊN thứ nó đang chờ,
                                        không được thay thế thứ đó. */}
                                        {isLoading && (
                                            <div className="absolute top-50 left-50 flex flex-column align-items-center gap-3 z-3" style={{ transform: 'translate(-50%, -50%)' }}>
                                                <ProgressSpinner strokeWidth="4" style={{ width: '50px', height: '50px' }} />
                                                <div className="font-medium text-primary">{t('Connecting...')}</div>
                                            </div>
                                        )}
                                        {error && (
                                            <div className="absolute top-50 left-50 flex flex-column align-items-center gap-3 z-3 w-9 md:w-6" style={{ transform: 'translate(-50%, -50%)' }}>
                                                <i className="pi pi-exclamation-circle text-4xl text-red-500 mb-2"></i>
                                                <Message severity="error" text={error} style={{ width: '100%' }} />
                                            </div>
                                        )}
                                        {
                                            <div className={`camera-view ${cameraTransition ? 'transitioning' : ''}`}>
                                                {activeCam?.streaming ? (
                                                    // For the main camera, use HTTP stream with potential iframe fallback
                                                    useIframeApproach ? (
                                                        <div className="relative w-full h-full">
                                                            <img
                                                                ref={iframeRef}
                                                                src={videoUrl}
                                                                alt={t('Video Feed')}
                                                                className="w-full h-full border-0"
                                                                style={{ backgroundColor: '#000', objectFit: 'contain' }}
                                                                onLoad={() => {
                                                                    addLog(t('Downloaded successful backup video feed'), 'success');
                                                                    setIsConnected(true);
                                                                    setIsLoading(false);
                                                                    setError(null);
                                                                }}
                                                                onError={(e) => {
                                                                    addLog(t('Backup video loading error'), 'error');
                                                                    handleImageError(e);
                                                                }}
                                                                crossOrigin="anonymous"
                                                            />
                                                        </div>
                                                    ) : (
                                                        <img
                                                            ref={videoRef}
                                                            src={videoUrl}
                                                            alt={t('Video Feed')}
                                                            className="w-full h-full"
                                                            onError={handleImageError}
                                                            onLoad={(e) => {
                                                                addLog(t('Loaded successful video feed'), 'success');
                                                                setIsConnected(true);
                                                                setIsLoading(false);
                                                                setError(null);
                                                            }}
                                                            crossOrigin="anonymous"
                                                            style={{ objectFit: 'contain' }}
                                                        />
                                                    )
                                                ) : (
                                                    // Khong phai camera dang phat -> khong co hinh, noi ro ly do
                                                    <div className="w-full h-full flex flex-column align-items-center justify-content-center gap-2 text-center px-4" style={{ backgroundColor: '#111' }}>
                                                        <i className={`pi ${activeCam?.online === false ? 'pi-times-circle text-red-400' : 'pi-video text-400'} text-5xl`} />
                                                        <div className="text-white font-medium">{activeCam?.name ?? t('Select a camera to begin')}</div>
                                                        <div className="text-300 text-sm">{activeCam?.message || statusBadge(activeCam).label}</div>
                                                    </div>
                                                )}
                                            </div>
                                        }

                                        <div className="absolute bottom-0 left-0 right-0 flex justify-content-between align-items-center p-3 bg-black-alpha-50">
                                            <div className="flex align-items-center gap-2">
                                                <Badge value={statusBadge(activeCam).label} severity={statusBadge(activeCam).severity} />
                                                <span className="text-white font-medium">{activeCam?.name ?? '—'}</span>
                                                {/* Tình trạng kết nối chung: trước đây nằm ở một hàng riêng
                                                phía trên khung hình, ăn mất ~50px chiều cao của chính
                                                khung hình mà chỉ nhắc lại thứ thanh này đã nói. */}
                                                <span className="hidden md:inline text-300 text-sm ml-2">{isLoading ? t('Connecting...') : isConnected ? t('Connection Successful') : t('Connection Lost')}</span>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button
                                                    icon={showLogs ? 'pi pi-times' : 'pi pi-list'}
                                                    className="p-button-rounded p-button-text p-button-sm text-white"
                                                    onClick={() => setShowLogs(!showLogs)}
                                                    tooltip={showLogs ? t('Hide log') : t('Show log')}
                                                    tooltipOptions={{ position: 'top' }}
                                                />
                                                {activeCam?.streaming && (
                                                    <Button
                                                        icon={useIframeApproach ? 'pi pi-image' : 'pi pi-window-maximize'}
                                                        className="p-button-rounded p-button-text p-button-sm text-white"
                                                        onClick={() => setUseIframeApproach(!useIframeApproach)}
                                                        tooltip={useIframeApproach ? t('Switch to image mode') : t('Switch to iframe mode')}
                                                        tooltipOptions={{ position: 'top' }}
                                                    />
                                                )}
                                                <Button icon="pi pi-refresh" className="p-button-rounded p-button-text p-button-sm text-white" onClick={retryLoadingImage} />
                                                <Button
                                                    icon={isFullscreen ? 'pi pi-window-minimize' : 'pi pi-arrows-alt'}
                                                    className="p-button-rounded p-button-text p-button-sm text-white"
                                                    onClick={toggleFullscreen}
                                                    tooltip={isFullscreen ? t('Exit fullscreen') : t('Fullscreen')}
                                                    tooltipOptions={{ position: 'top' }}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Secondary Cameras */}
                                <div className="camera-thumbs">
                                    {/* Bỏ đúng camera ĐANG XEM khỏi dải ảnh nhỏ, chứ không phải
                                        bỏ cứng camera đầu danh sách.
                                        LỖI CŨ: chỗ này là cameras.slice(1) — luôn cắt phần tử đầu
                                        (camera chính). Nên sau khi đổi sang CAM003 thì CAM003 vẫn
                                        nằm trong dải, còn CAM001 đang không được xem lại biến mất
                                        — không có đường quay về, phải tải lại trang.
                                        Giữ nguyên thứ tự mảng, chỉ lọc bỏ cái đang xem, nên các ô
                                        không nhảy lung tung mỗi lần đổi. */}
                                    {cameras
                                        .map((camera, index) => ({ camera, index }))
                                        .filter((x) => x.index !== activeCamera)
                                        .map(({ camera, index }) => (
                                            <div key={camera.id} className="camera-thumb">
                                                <div className="secondary-camera-container border-round-lg overflow-hidden cursor-pointer shadow-2 hover:shadow-5" onClick={() => handleCameraSwitch(index)}>
                                                    <div className="relative w-full h-full">
                                                        <div className="w-full h-full flex align-items-center justify-content-center" style={{ backgroundColor: camera.online === false ? '#2a1416' : '#14181f', minHeight: 96 }}>
                                                            <i
                                                                className={`pi ${camera.streaming ? 'pi-video' : camera.online === true ? 'pi-check-circle' : camera.online === false ? 'pi-times-circle' : 'pi-question-circle'} text-3xl ${
                                                                    camera.online === false ? 'text-red-400' : 'text-300'
                                                                }`}
                                                            />
                                                        </div>
                                                        <div className="absolute bottom-0 left-0 right-0 px-2 py-1 bg-black-alpha-70">
                                                            <div className="flex align-items-center gap-1" title={`${camera.name} — ${statusBadge(camera).label}`}>
                                                                {/* Chấm màu thay cho huy hiệu chữ: ô chỉ rộng vài rem, nhét thêm
                                                                chữ "Camera unavailable" vào là tên camera bị đẩy xuống ba
                                                                dòng và tràn ra ngoài khung. */}
                                                                <span className={`thumb-dot bg-${statusBadge(camera).severity === 'success' ? 'green' : statusBadge(camera).severity === 'danger' ? 'red' : 'yellow'}-400`} />
                                                                <span className="text-white text-xs thumb-name">{camera.name}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Features Section */}
                <section id="features" className="py-8 surface-section">
                    <div className="container mx-auto px-4">
                        <div className="text-center mb-6">
                            <h2 className="muc-tieu-de mb-3 text-900">{t('Notable Features')}</h2>
                            <p className="text-xl text-700 line-height-3 mb-6">{t('Discover the advanced features of Smart Camera system')}</p>
                        </div>

                        {/* Danh sách hai cột thay cho bốn thẻ giống hệt nhau: đọc
                            như một bản mô tả, biểu tượng đứng đầu dòng để dò nhanh. */}
                        <ul className="tinh-nang">
                            {features.map((feature, i) => (
                                <li key={i}>
                                    <i className={`${feature.icon} tinh-nang-icon`} aria-hidden="true"></i>
                                    <div>
                                        <h3 className="tinh-nang-ten">{feature.title}</h3>
                                        <p className="tinh-nang-mo-ta">{feature.description}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* How It Works Section */}
                <section id="how-it-works" className="py-8 surface-0">
                    <div className="container mx-auto px-4">
                        <div className="text-center mb-6">
                            <h2 className="muc-tieu-de mb-3 text-900">{t('How it works')}</h2>
                            <p className="text-xl text-700 line-height-3 mb-6">{t('Simple process to start using Smart Camera')}</p>
                        </div>

                        <div className="flex justify-content-center">
                            <div className="w-full md:w-8">
                                <Timeline
                                    value={events}
                                    align="alternate"
                                    className="customized-timeline"
                                    content={(item) => (
                                        <Card className="mb-3 surface-card shadow-2" title={item.status}>
                                            <p className="text-700 line-height-3">
                                                {item.date === `${t('Step')} 1` && t('Connect your camera to Smart Camera via WiFi or wired network.')}
                                                {item.date === `${t('Step')} 2` && t('Customize camera settings and notification features according to your needs.')}
                                                {item.date === `${t('Step')} 3` && t('Access remote systems through web or mobile applications.')}
                                                {item.date === `${t('Step')} 4` && t('Receive instant notifications when abnormal events are detected.')}
                                            </p>
                                        </Card>
                                    )}
                                    marker={(item) => (
                                        <span className="flex w-2rem h-2rem align-items-center justify-content-center text-white border-circle z-1" style={{ backgroundColor: item.color }}>
                                            <i className={item.icon}></i>
                                        </span>
                                    )}
                                />
                            </div>
                        </div>
                    </div>
                </section>

                {/* CTA Section */}
                {/* Dải này TỰ quyết định màu nền và màu chữ (xem .cta-band trong
                    styles/layout/_identity.scss).

                    Trước đây nó là `surface-900` + `text-white`. Thang surface-* của
                    PrimeReact ĐẢO CHIỀU giữa hai chế độ: ở bộ sáng surface-900 là
                    #111827 (gần đen), ở bộ tối surface-900 là #ffffff (trắng tinh).
                    Còn `text-white` thì không đảo. Nên ở chế độ tối dải này thành
                    chữ trắng trên nền trắng — mất chữ. Hễ ghép màu chữ cố định với
                    một lớp surface-* là chắc chắn hỏng ở một trong hai chế độ. */}
                <section className="py-8 text-center cta-band">
                    <div className="container mx-auto px-4">
                        <h2 className="muc-tieu-de mb-4">{t('Start Today')}</h2>
                        <p className="text-xl line-height-3 mb-6 max-w-30rem mx-auto cta-band-sub">{t('Login to fully access features and start protecting your space')}</p>
                        <Button label={t('Login')} icon="pi pi-sign-in" onClick={handleLogin} className="p-button-rounded p-button-lg cta-band-btn" />
                    </div>
                </section>

                {/* Footer */}
                <footer className="surface-section py-6 text-center">
                    <div className="container mx-auto px-4">
                        <img src="/layout/images/logo_ITI.png" alt="logo" style={{ height: '60px', width: '60px' }} className="mb-3" />
                        <img src="/layout/images/logo_AIRC.png" alt="logo" style={{ height: '60px', width: '60px', borderRadius: '50%' }} className="mb-3" />
                        <h3 className="text-2xl font-medium text-900 mb-3">{t('Smart Camera')}</h3>
                        <p className="text-700 line-height-3 mb-4">{t('© 2025 Smart Camera. All rights reserved.')}</p>
                        <div className="flex justify-content-center gap-4">
                            <a className="cursor-pointer text-700 hover:text-primary transition-colors transition-duration-300">
                                <i className="pi pi-facebook text-2xl"></i>
                            </a>
                            <a className="cursor-pointer text-700 hover:text-primary transition-colors transition-duration-300">
                                <i className="pi pi-twitter text-2xl"></i>
                            </a>
                            <a className="cursor-pointer text-700 hover:text-primary transition-colors transition-duration-300">
                                <i className="pi pi-instagram text-2xl"></i>
                            </a>
                        </div>
                    </div>
                </footer>

                {/* Custom Styles */}
                <style jsx>{`
                    /* Thanh điều hướng đã có nút ☰ riêng mở Sidebar (navbarEndTemplate);
                       nút ☰ dựng sẵn của Menubar thành cái thứ hai, bấm ra một menu
                       khác. Giữ một nút. */
                    .landing-page :global(.p-menubar-button) {
                        display: none !important;
                    }
                    .landing-page {
                        overflow-x: hidden;
                        padding-top: 4rem; /* Space for fixed navbar */
                    }
                    .hero-section {
                        min-height: 80vh;
                        display: flex;
                        align-items: center;
                    }
                    /* ---- Chữ tiêu đề: Be Vietnam Pro (app/fonts.ts) ---- */
                    .hero-tieu-de {
                        font-family: var(--font-display), var(--font-family);
                        font-size: clamp(2.25rem, 4.6vw, 3.75rem);
                        font-weight: 700;
                        letter-spacing: -0.025em;
                        line-height: 1.08;
                        max-width: 14ch;
                    }
                    .hero-chu p {
                        max-width: 34rem;
                    }
                    .muc-tieu-de {
                        font-family: var(--font-display), var(--font-family);
                        font-size: clamp(1.75rem, 3vw, 2.25rem);
                        font-weight: 700;
                        letter-spacing: -0.02em;
                        line-height: 1.15;
                    }
                    /* Vào trang: chữ hero hiện trước, khung ảnh lấy nét theo sau. */
                    .hero-chu {
                        animation: g-hien 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) backwards;
                    }
                    @keyframes g-hien {
                        from {
                            opacity: 0;
                            transform: translateY(8px);
                        }
                    }

                    /* ---- Khung ngắm quanh ảnh hero ---- */
                    .khung-ngam {
                        position: relative;
                        padding: 14px;
                    }
                    .kn-goc {
                        position: absolute;
                        width: 34px;
                        height: 34px;
                        border: 0 solid var(--primary-color);
                        animation: g-ngam 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) 0.25s backwards;
                    }
                    .kn-tt {
                        top: 0;
                        left: 0;
                        border-top-width: 3px;
                        border-left-width: 3px;
                        --dx: -22px;
                        --dy: -22px;
                    }
                    .kn-tp {
                        top: 0;
                        right: 0;
                        border-top-width: 3px;
                        border-right-width: 3px;
                        --dx: 22px;
                        --dy: -22px;
                    }
                    .kn-dt {
                        bottom: 0;
                        left: 0;
                        border-bottom-width: 3px;
                        border-left-width: 3px;
                        --dx: -22px;
                        --dy: 22px;
                    }
                    .kn-dp {
                        bottom: 0;
                        right: 0;
                        border-bottom-width: 3px;
                        border-right-width: 3px;
                        --dx: 22px;
                        --dy: 22px;
                    }
                    @keyframes g-ngam {
                        from {
                            opacity: 0;
                            transform: translate(var(--dx), var(--dy));
                        }
                    }

                    /* ---- Tính năng: danh sách hai cột ---- */
                    .tinh-nang {
                        list-style: none;
                        margin: 0 auto;
                        padding: 0;
                        max-width: 60rem;
                        display: grid;
                        grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
                        column-gap: 3rem;
                    }
                    .tinh-nang li {
                        display: flex;
                        gap: 1rem;
                        align-items: flex-start;
                        padding: 1.5rem 0;
                        border-top: 1px solid var(--surface-border);
                    }
                    .tinh-nang-icon {
                        font-size: 1.25rem;
                        color: var(--primary-color);
                        background: color-mix(in srgb, var(--primary-color) 10%, transparent);
                        width: 2.75rem;
                        height: 2.75rem;
                        border-radius: 8px;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        flex: 0 0 auto;
                    }
                    .tinh-nang-ten {
                        font-size: 1.125rem;
                        font-weight: 600;
                        color: var(--text-color);
                        margin: 0.15rem 0 0.35rem;
                    }
                    .tinh-nang-mo-ta {
                        margin: 0;
                        color: var(--text-color-secondary);
                        line-height: 1.55;
                    }
                    .video-container {
                        aspect-ratio: 16/9;
                        position: relative;
                        overflow: hidden;
                    }

                    /* ---------------------------------------------------------
                       KHUNG CAMERA TRÊN TRANG NGOÀI — to gần kín màn hình
                       ---------------------------------------------------------
                       BÀI TOÁN
                       Khung hình 16:9 mà chỉ đặt bề rộng thì trên màn hình RỘNG MÀ
                       THẤP (laptop 16:10, cửa sổ có thêm thanh dấu trang, màn hình
                       ngang của điện thoại) chiều cao suy ra sẽ vượt quá màn, người
                       xem phải cuộn mới thấy hết — hỏng hẳn ý nghĩa "trình diễn".
                       Ngược lại nếu chỉ đặt theo chiều cao thì trên màn hình DỌC
                       khung lại bé tí, thừa hai bên.

                       CÁCH GIẢI
                       Chặn theo CẢ HAI chiều rồi để trình duyệt tự chọn cái nhỏ hơn:
                       bề rộng tối đa 100%, ĐỒNG THỜI không vượt quá phần bề rộng mà
                       chiều cao còn lại cho phép — tức (chiều cao còn lại × 16/9).
                       Nhờ vậy một công thức chạy đúng cho mọi tỉ lệ màn hình, không
                       cần liệt kê từng cỡ máy.

                       max(24rem, …) để chặn trường hợp cửa sổ bị kéo thấp quá làm
                       phép trừ ra số âm — khi đó thà cho cuộn còn hơn khung biến mất.

                       Dùng svh trước, vh làm dự phòng: trên di động, 100vh tính cả
                       phần bị thanh địa chỉ che, nên khung bị hụt xuống dưới mép màn.
                    */
                    /* ---------------------------------------------------------
                       KHUNG CAMERA TRÊN TRANG NGOÀI — to gần kín màn hình
                       ---------------------------------------------------------
                       CÁCH LÀM SAI MÀ TÔI ĐÃ THỬ TRƯỚC
                       Đặt sẵn một hằng số "chừa bao nhiêu pixel cho tiêu đề, thanh
                       trạng thái và dải ảnh nhỏ", rồi tính bề rộng khung hình từ
                       (chiều cao màn − hằng số đó). Sai ở hai chỗ:
                         1. Hằng số phải đoán, và đoán sai thì hoặc tràn khỏi màn
                            hoặc phí chỗ — mỗi cỡ màn lại sai một kiểu.
                         2. Sửa một dòng chữ hay đổi cỡ ảnh nhỏ là hằng số hết đúng,
                            mà không có gì báo cho biết.

                       CÁCH LÀM ĐÚNG
                       Để flexbox tự đo. Cả khu cao đúng một màn; tiêu đề, thanh
                       trạng thái và dải ảnh nhỏ chiếm chiều cao tự nhiên của chúng;
                       khung camera nhận TẤT CẢ phần còn lại (flex: 1). Không còn con
                       số nào phải đoán, và thêm bớt chữ về sau vẫn tự đúng.

                       min-height: 0 là bắt buộc trên mọi mắt xích flex: mặc định một
                       ô flex không co nhỏ hơn nội dung của nó, nên thiếu dòng này thì
                       khung camera đẩy dải ảnh nhỏ rơi xuống dưới mép màn — đúng lỗi
                       đã gặp.
                    */
                    .camera-section {
                        display: flex;
                        flex-direction: column;
                        padding: 1rem 0 1.5rem;
                        /* Thanh điều hướng cố định cao 4rem đè lên đầu trang, nên nút
                           "Camera" trên thanh phải cuộn tới chỗ thấp hơn nó. */
                        scroll-margin-top: 4rem;
                    }
                    .camera-shell {
                        width: 100%;
                        max-width: 2200px;
                        margin: 0 auto;
                        padding: 0 clamp(0.5rem, 2vw, 2rem);
                        display: flex;
                        flex-direction: column;
                        flex: 1 1 auto;
                        min-height: 0;
                    }
                    .camera-heading {
                        margin-bottom: 0.75rem;
                        flex: 0 0 auto;
                    }
                    .camera-body,
                    .camera-body-inner {
                        display: flex;
                        flex-direction: column;
                        flex: 1 1 auto;
                        min-height: 0;
                    }
                    /* Mốc neo cho bảng nhật ký nổi ở trên. */
                    .camera-body-inner {
                        position: relative;
                    }
                    /* Ô chứa khung hình: nuốt hết chiều cao thừa rồi căn giữa khung
                       16:9 bên trong. */
                    .camera-stage-slot {
                        flex: 1 1 auto;
                        min-height: 0;
                        display: flex;
                        justify-content: center;
                        align-items: stretch;
                    }
                    .camera-stage {
                        position: relative;
                        overflow: hidden;
                        background: #000;
                        /* Cao bằng ô chứa, rộng theo tỉ lệ 16:9 suy ra từ chiều cao —
                           nên trên màn rộng-mà-thấp nó tự hẹp lại thay vì tràn xuống
                           dưới, còn trên màn dọc thì bị chặn bởi max-width. */
                        height: 100%;
                        aspect-ratio: 16 / 9;
                        max-width: 100%;
                    }
                    /* Điện thoại dọc: không ép cao một màn, để trang chảy tự nhiên;
                       ép cao chỉ tạo ra hai mảng trống trên dưới. */
                    /* ---- Chế độ "gần như toàn màn hình" trên máy tính ----
                       Muốn hình to gần kín màn mà KHÔNG phải bấm nút, chỉ có một cách:
                       lấy lại chỗ của những thứ đang nằm quanh nó. Hai thứ chiếm chỗ
                       nhiều nhất là tiêu đề (~75px) và dải ảnh nhỏ (~90px).

                       Tiêu đề: bỏ trên máy tính. Phần đầu trang ngay bên trên đã nói
                       hệ thống này là gì rồi, nhắc lại ngay phía trên khung hình chỉ
                       tốn chiều cao. Điện thoại thì giữ, vì ở đó trang chảy tự nhiên
                       chứ không ép cao một màn nên không mất gì.

                       Dải ảnh nhỏ: cho NỔI ĐÈ lên góc dưới khung hình thay vì nằm
                       dưới. Vì nó thoát khỏi dòng chảy nên ô chứa khung tự giãn ra
                       chiếm nốt phần đó — không cần chỉnh thêm con số nào.
                    */
                    @media screen and (min-width: 768px) {
                        .camera-heading {
                            display: none;
                        }
                        /* Khung hình cao trọn một màn, dải ảnh nhỏ nằm NGAY DƯỚI mép
                           màn — nhìn camera thì chỉ thấy camera, cuộn xuống một chút
                           là tới các ô chuyển camera. Cố ý không cho ảnh nhỏ đè lên
                           hình: hình đang chiếu là thứ người xem cần nhìn rõ. */
                        .camera-stage-slot {
                            height: calc(100vh - 6.5rem);
                            height: calc(100svh - 6.5rem);
                            flex: 0 0 auto;
                        }
                        .camera-section {
                            /* TRỪ ĐI 4rem của thanh điều hướng, đừng lấy trọn 100svh.
                               Thanh điều hướng cố định luôn che 4rem trên cùng, và
                               scroll-margin-top ở trên đẩy cả khu xuống đúng 4rem để
                               tránh nó — nên khu chỉ còn (một màn − 4rem) chỗ dùng
                               được. Lấy trọn 100svh thì 4rem cuối, tức dải ảnh nhỏ,
                               rơi ra ngoài mép dưới. Đã đo: thiếu đúng 64px ở mọi cỡ
                               màn hình, trong khi nội dung bên trong vừa khít. */
                            min-height: calc(100vh - 4rem);
                            min-height: calc(100svh - 4rem);
                            padding-top: 1rem;
                        }
                    }
                    @media screen and (max-width: 767px) {
                        .camera-stage-slot {
                            display: block;
                        }
                        .camera-stage {
                            height: auto;
                            width: 100%;
                        }
                    }
                    /* Toàn màn hình: bỏ mọi giới hạn, không còn gì để chừa chỗ. */
                    .camera-stage:fullscreen {
                        max-width: none;
                        width: 100vw;
                        height: 100vh;
                        height: 100svh;
                        aspect-ratio: auto;
                        border-radius: 0;
                    }
                    .camera-stage:fullscreen :global(img) {
                        width: 100%;
                        height: 100%;
                    }
                    /* Dải ảnh nhỏ: chiều cao cố định, cuộn ngang khi chật. */
                    .camera-thumbs {
                        display: flex;
                        gap: 0.5rem;
                        /* Căn giữa cho thẳng hàng với khung hình (khung cũng căn giữa
                           trong ô chứa). Để mặc định dạt trái thì nhìn lệch hẳn. */
                        justify-content: center;
                        overflow-x: auto;
                        padding-bottom: 0.25rem;
                        scrollbar-width: thin;
                        flex: 0 0 auto;
                    }
                    .camera-thumb {
                        flex: 0 0 auto;
                        width: clamp(5.5rem, 7vw, 9rem);
                    }
                    .thumb-dot {
                        width: 0.5rem;
                        height: 0.5rem;
                        border-radius: 50%;
                        flex: 0 0 auto;
                    }
                    /* Nhật ký nổi lên trên khung hình: nếu để trong dòng chảy thì
                       bật nhật ký lên là khung hình co lại một khúc, rất khó chịu. */
                    .log-panel {
                        position: absolute;
                        z-index: 6;
                        top: 1rem;
                        left: 1rem;
                        right: 1rem;
                        max-width: 40rem;
                        opacity: 0.97;
                    }
                    .thumb-name {
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        min-width: 0;
                    }
                    .secondary-camera-container {
                        aspect-ratio: 16/9;
                        position: relative;
                        overflow: hidden;
                        transition: all 0.3s ease;
                        border: 3px solid transparent;
                    }
                    .secondary-camera-container.active-camera {
                        border-color: var(--primary-color);
                        transform: scale(1.02);
                        box-shadow: 0 0 0 3px rgba(var(--primary-color-rgb), 0.3);
                    }
                    .camera-transition-overlay {
                        position: absolute;
                        top: 0;
                        left: 0;
                        width: 100%;
                        height: 100%;
                        background-color: rgba(0, 0, 0, 0.7);
                        z-index: 5;
                        opacity: 0;
                        pointer-events: none;
                        transition: opacity 0.3s ease;
                    }
                    .camera-transition-overlay.active {
                        opacity: 1;
                    }
                    .camera-view {
                        width: 100%;
                        height: 100%;
                        transition: transform 0.4s ease, opacity 0.3s ease;
                    }
                    .camera-view.transitioning {
                        transform: scale(1.05);
                        opacity: 0.8;
                    }
                    .blur-image {
                        filter: blur(8px);
                        transform: scale(1.05);
                    }
                    .camera-overlay {
                        background-color: rgba(0, 0, 0, 0.4);
                        transition: opacity 0.3s ease;
                    }
                    .secondary-camera-container:hover .camera-overlay {
                        background-color: rgba(0, 0, 0, 0.6);
                    }
                    .secondary-camera-container:hover .pi-eye {
                        transform: scale(1.2);
                        transition: transform 0.3s ease;
                    }
                    .customized-timeline .p-timeline-event-opposite {
                        flex: 0;
                    }
                    .customized-timeline .p-card {
                        margin-top: 1rem;
                        margin-bottom: 1rem;
                    }
                    @media screen and (max-width: 768px) {
                        .hero-section {
                            min-height: auto;
                            padding: 4rem 0;
                        }
                        .camera-thumb {
                            width: 6.5rem;
                        }
                    }
                `}</style>
            </div>
        </ClientOnly>
    );
}
