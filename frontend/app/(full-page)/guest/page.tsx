'use client';

import { useEffect, useRef, useState } from 'react';
import { Card } from 'primereact/card';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Badge } from 'primereact/badge';
import { Button } from 'primereact/button';
import { Panel } from 'primereact/panel';
import { Message } from 'primereact/message';
import { Divider } from 'primereact/divider';
import { Carousel } from 'primereact/carousel';
import { Timeline } from 'primereact/timeline';
import { Menubar } from 'primereact/menubar';
import { Sidebar } from 'primereact/sidebar';
import { TabView, TabPanel } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import io, { Socket } from 'socket.io-client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

export default function GuestPage() {
    const [isConnected, setIsConnected] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [videoUrl, setVideoUrl] = useState<string>('');
    const [visibleSidebar, setVisibleSidebar] = useState(false);
    const [activeCamera, setActiveCamera] = useState(0);
    const [motionDetected, setMotionDetected] = useState(false);
    const [lastMotionTime, setLastMotionTime] = useState<string>('Không có');
    const [recordingStatus, setRecordingStatus] = useState<'active' | 'inactive'>('inactive');
    const [cameraTransition, setCameraTransition] = useState(false);
    const socketRef = useRef<typeof Socket | null>(null);
    const videoRef = useRef<HTMLImageElement>(null);
    const router = useRouter();
    
    // Function to handle camera switching with transition effect
    const handleCameraSwitch = (index: number) => {
        if (index === activeCamera) return;
        
        // Start transition effect
        setCameraTransition(true);
        
        // Change camera after a short delay
        setTimeout(() => {
            setActiveCamera(index);
            
            // End transition effect after camera has changed
            setTimeout(() => {
                setCameraTransition(false);
            }, 300);
        }, 200);
    };
    
    // Camera data for the multi-camera view
    const cameras = [
        { id: 1, name: 'Camera Chính', status: 'online', url: 'http://localhost:5000/video_feed' },
        { id: 2, name: 'Camera Phụ 1', status: 'online', url: '/layout/images/camera-placeholder-1.jpg' },
        { id: 3, name: 'Camera Phụ 2', status: 'online', url: '/layout/images/camera-placeholder-2.jpg' },
        { id: 4, name: 'Camera Phụ 3', status: 'online', url: '/layout/images/camera-placeholder-3.jpg' }
    ];
    
    // Features for the landing page
    const features = [
        {
            title: 'Giám sát thời gian thực',
            description: 'Xem video trực tiếp từ camera an ninh của bạn mọi lúc, mọi nơi',
            icon: 'pi pi-video'
        },
        {
            title: 'Phát hiện chuyển động',
            description: 'Nhận thông báo khi phát hiện chuyển động bất thường',
            icon: 'pi pi-exclamation-triangle'
        },
        {
            title: 'Lưu trữ đám mây',
            description: 'Lưu trữ video an toàn trên đám mây để xem lại bất cứ lúc nào',
            icon: 'pi pi-cloud'
        },
        {
            title: 'Phân tích AI',
            description: 'Công nghệ AI tiên tiến giúp nhận diện đối tượng và cảnh báo thông minh',
            icon: 'pi pi-cog'
        }
    ];
    
    // Timeline events
    const events = [
        { status: 'Kết nối camera', date: 'Bước 1', icon: 'pi pi-video', color: '#607D8B' },
        { status: 'Thiết lập cấu hình', date: 'Bước 2', icon: 'pi pi-cog', color: '#9C27B0' },
        { status: 'Giám sát từ xa', date: 'Bước 3', icon: 'pi pi-mobile', color: '#673AB7' },
        { status: 'Nhận thông báo', date: 'Bước 4', icon: 'pi pi-bell', color: '#FF9800' }
    ];

    useEffect(() => {
        // Set video URL with timestamp to prevent caching
        setVideoUrl(`http://localhost:5000/video_feed`);
        
        // Simulate motion detection (for demo purposes)
        const motionInterval = setInterval(() => {
            const shouldDetectMotion = Math.random() > 0.7;
            if (shouldDetectMotion) {
                setMotionDetected(true);
                setLastMotionTime(new Date().toLocaleTimeString());
                
                // Reset motion detection after 5 seconds
                setTimeout(() => {
                    setMotionDetected(false);
                }, 5000);
            }
        }, 15000);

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
            clearInterval(motionInterval);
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

    const handleLogin = () => {
        router.push('/auth/login');
    };

    const headerTemplate = (
        <div className="flex justify-between items-center p-3">
            <div className="flex align-items-center gap-2">
                <i className="pi pi-video text-2xl text-primary" />
                <h2 className="text-xl font-medium m-0">Camera An Ninh - Chế độ khách</h2>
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

    // Navbar items
    const navbarItems = [
        {
            label: 'Trang chủ',
            icon: 'pi pi-home'
        },
        {
            label: 'Tính năng',
            icon: 'pi pi-star',
            command: () => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })
        },
        {
            label: 'Hướng dẫn',
            icon: 'pi pi-info-circle',
            command: () => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })
        },
        {
            label: 'Đăng nhập',
            icon: 'pi pi-sign-in',
            command: handleLogin
        }
    ];

    // Navbar logo template
    const navbarStartTemplate = () => {
        return (
            <div className="flex align-items-center gap-2">
                <img src="/layout/images/SClogo.jpg" alt="SmartCam Logo" height="40" width="40" style={{ borderRadius: '50%' }} />
                <span className="font-bold text-xl text-900">SmartCam</span>
            </div>
        );
    };

    // Mobile menu button template
    const navbarEndTemplate = () => {
        return (
            <div className="flex align-items-center md:hidden">
                <Button icon="pi pi-bars" onClick={() => setVisibleSidebar(true)} className="p-button-rounded p-button-text" />
            </div>
        );
    };

    return (
        <div className="landing-page">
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
                        <img src="/layout/images/SClogo.jpg" alt="SmartCam Logo" height="40" width="40" style={{ borderRadius: '50%' }} />
                        <span className="font-bold text-xl text-900">SmartCam</span>
                    </div>
                    {navbarItems.map((item, i) => (
                        <Button key={i} label={item.label} icon={item.icon} onClick={() => {
                            if (item.command) item.command();
                            setVisibleSidebar(false);
                        }} className="p-button-text w-full justify-content-start" />
                    ))}
                </div>
            </Sidebar>
            {/* Hero Section */}
            <section className="hero-section surface-0 text-center pt-8">
                <div className="py-6 px-4 mx-auto">
                    <div className="flex flex-column md:flex-row align-items-center justify-content-between gap-5">
                        <div className="flex-1 text-left pl-6">
                            <span className="block text-blue-600 font-bold mb-1">SMARTCAM</span>
                            <h1 className="text-6xl font-bold mb-4 text-900">Giải pháp giám sát <br /><span className="text-primary">thông minh</span></h1>
                            <p className="mt-0 mb-4 text-700 line-height-3 text-xl">Hệ thống camera an ninh thông minh với khả năng phân tích AI tiên tiến, giúp bảo vệ ngôi nhà và doanh nghiệp của bạn.</p>
                            
                            <div className="flex gap-3 mt-5">
                                <Button label="Đăng nhập" icon="pi pi-user" onClick={handleLogin} className="p-button-raised p-button-rounded" />
                                <Button label="Tìm hiểu thêm" icon="pi pi-info-circle" className="p-button-outlined p-button-rounded" onClick={() => document.getElementById('camera-section')?.scrollIntoView({ behavior: 'smooth' })} />
                            </div>
                        </div>
                        
                        <div className="flex-1 relative">
                            <div className="video-container shadow-8 border-round-xl overflow-hidden">
                                <img 
                                    src="/layout/images/preview.jpg" 
                                    alt="Camera Preview" 
                                    className="object-cover" 
                                    style={{ width: '100%', height: '100%' }}
                                />
                                <div className="absolute bottom-0 left-0 right-0 flex justify-content-between align-items-center p-3 bg-black-alpha-50">
                                    <div className="flex align-items-center gap-2">
                                        <Badge value="DEMO" severity="info" />
                                        <span className="text-white font-medium">Camera Preview</span>
                                    </div>
                                    <Button
                                        icon="pi pi-arrow-down"
                                        className="p-button-rounded p-button-text p-button-sm text-white"
                                        onClick={() => document.getElementById('camera-section')?.scrollIntoView({ behavior: 'smooth' })}
                                        tooltip="Xem camera trực tiếp"
                                        tooltipOptions={{ position: 'top' }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
            
            {/* Camera Section */}
            <section id="camera-section" className="py-6 surface-section">
                <div className="container mx-auto px-4">
                    <div className="text-center mb-5">
                        <h2 className="text-4xl font-bold mb-3 text-900">Hệ thống giám sát trực tiếp</h2>
                        <p className="text-xl text-700 line-height-3 mb-5">Xem camera trực tiếp và quản lý hệ thống giám sát của bạn</p>
                    </div>
                    
                    <div className="grid grid-nogutter">
                        <div className="col-12 mx-auto" style={{ maxWidth: '1000px' }}>
                            {/* Main Camera View */}
                            <div className="video-container shadow-8 border-round-xl overflow-hidden mb-3 relative">
                                <div className={`camera-transition-overlay ${cameraTransition ? 'active' : ''}`}></div>
                                {isLoading ? (
                                    <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 z-1">
                                        <ProgressSpinner strokeWidth="4" style={{ width: '50px', height: '50px' }} />
                                        <div className="font-medium text-primary">Đang kết nối...</div>
                                    </div>
                                ) : error ? (
                                    <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 w-4/5 md:w-2/3 z-1">
                                        <i className="pi pi-exclamation-circle text-4xl text-red-500 mb-2"></i>
                                        <Message severity="error" text={error} style={{ width: '100%' }} />
                                    </div>
                                ) : (
                                    <div className={`camera-view ${cameraTransition ? 'transitioning' : ''}`}>
                                        <img
                                            ref={videoRef}
                                            src={cameras[activeCamera].url}
                                            alt="Video Feed"
                                            className="w-full h-full object-cover"
                                            onError={handleImageError}
                                        />
                                    </div>
                                )}

                                
                                <div className="absolute bottom-0 left-0 right-0 flex justify-content-between align-items-center p-3 bg-black-alpha-50">
                                    <div className="flex align-items-center gap-2">
                                        <Badge value={isConnected ? "LIVE" : "OFFLINE"} severity={isConnected ? "success" : "danger"} />
                                        <span className="text-white font-medium">{cameras[activeCamera].name}</span>
                                    </div>
                                    <Button
                                        icon="pi pi-refresh"
                                        className="p-button-rounded p-button-text p-button-sm text-white"
                                        onClick={retryLoadingImage}
                                    />
                                </div>
                            </div>
                            
                            {/* Secondary Cameras */}
                            <div className="grid grid-nogutter">
                                {cameras.slice(1).map((camera, index) => (
                                    <div key={camera.id} className="col-4 p-1">
                                        <div 
                                            className={`secondary-camera-container border-round-lg overflow-hidden cursor-pointer shadow-2 hover:shadow-5 ${activeCamera === index + 1 ? 'active-camera' : ''}`}
                                            onClick={() => handleCameraSwitch(index + 1)}
                                        >
                                            <div className="relative w-full h-full">
                                                <img 
                                                    src={camera.url} 
                                                    alt={camera.name}
                                                    className="w-full h-full object-cover blur-image"
                                                />
                                                <div className="absolute top-0 left-0 w-full h-full flex justify-content-center align-items-center camera-overlay">
                                                    <i className="pi pi-eye text-white text-4xl"></i>
                                                </div>
                                                <div className="absolute bottom-0 left-0 right-0 p-2 bg-black-alpha-50">
                                                    <div className="flex align-items-center gap-1">
                                                        <Badge value="LIVE" severity="success" style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }} />
                                                        <span className="text-white text-xs">{camera.name}</span>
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
                        <h2 className="text-4xl font-bold mb-3 text-900">Tính năng nổi bật</h2>
                        <p className="text-xl text-700 line-height-3 mb-6">Khám phá các tính năng tiên tiến của hệ thống SmartCam</p>
                    </div>
                    
                    <div className="grid grid-nogutter">
                        {features.map((feature, i) => (
                            <div key={i} className="col-12 md:col-6 lg:col-3 p-4">
                                <div className="p-4 border-1 surface-border border-round h-full surface-card shadow-2 hover:shadow-5 transition-duration-300">
                                    <div className="text-center mb-3">
                                        <i className={`${feature.icon} text-4xl text-primary`}></i>
                                    </div>
                                    <h3 className="text-xl font-medium text-900 text-center mb-3">{feature.title}</h3>
                                    <p className="text-700 line-height-3 text-center">{feature.description}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>
            
            {/* How It Works Section */}
            <section id="how-it-works" className="py-8 surface-0">
                <div className="container mx-auto px-4">
                    <div className="text-center mb-6">
                        <h2 className="text-4xl font-bold mb-3 text-900">Cách thức hoạt động</h2>
                        <p className="text-xl text-700 line-height-3 mb-6">Quy trình đơn giản để bắt đầu sử dụng SmartCam</p>
                    </div>
                    
                    <div className="flex justify-content-center">
                        <div className="w-full md:w-8">
                            <Timeline value={events} align="alternate" className="customized-timeline" content={(item) => (
                                <Card className="mb-3 surface-card shadow-2" title={item.status}>
                                    <p className="text-700 line-height-3">
                                        {item.date === 'Bước 1' && 'Kết nối camera của bạn với hệ thống SmartCam qua WiFi hoặc mạng có dây.'}
                                        {item.date === 'Bước 2' && 'Tùy chỉnh các thiết lập camera và các tính năng thông báo theo nhu cầu của bạn.'}
                                        {item.date === 'Bước 3' && 'Truy cập hệ thống từ xa thông qua ứng dụng web hoặc điện thoại di động.'}
                                        {item.date === 'Bước 4' && 'Nhận thông báo tức thì khi có sự kiện bất thường được phát hiện.'}
                                    </p>
                                </Card>
                            )} marker={(item) => (
                                <span className="flex w-2rem h-2rem align-items-center justify-content-center text-white border-circle z-1" style={{ backgroundColor: item.color }}>
                                    <i className={item.icon}></i>
                                </span>
                            )} />
                        </div>
                    </div>
                </div>
            </section>
            
            {/* CTA Section */}
            <section className="py-8 surface-900 text-center">
                <div className="container mx-auto px-4">
                    <h2 className="text-4xl font-bold mb-4 text-white">Bắt đầu ngay hôm nay</h2>
                    <p className="text-xl text-white-alpha-70 line-height-3 mb-6 max-w-30rem mx-auto">Đăng nhập để truy cập đầy đủ tính năng và bắt đầu bảo vệ không gian của bạn</p>
                    <Button label="Đăng nhập" icon="pi pi-sign-in" onClick={handleLogin} className="p-button-rounded p-button-lg" />
                </div>
            </section>
            
            {/* Footer */}
            <footer className="surface-section py-6 text-center">
                <div className="container mx-auto px-4">
                    <img src="/layout/images/SClogo.jpg" alt="logo" style={{ height: '60px', width: '60px', borderRadius: '50%' }} className="mb-3" />
                    <h3 className="text-2xl font-medium text-900 mb-3">SmartCam</h3>
                    <p className="text-700 line-height-3 mb-4">© 2025 SmartCam. All rights reserved.</p>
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
                .landing-page {
                    overflow-x: hidden;
                    padding-top: 4rem; /* Space for fixed navbar */
                }
                .hero-section {
                    min-height: 80vh;
                    display: flex;
                    align-items: center;
                }
                .video-container {
                    aspect-ratio: 16/9;
                    position: relative;
                    overflow: hidden;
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
                }
            `}</style>
        </div>
    );
}
