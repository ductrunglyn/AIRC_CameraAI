'use client';

import { useEffect, useRef, useState } from 'react';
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
    const videoRef = useRef<HTMLImageElement>(null);
    const iframeRef = useRef<HTMLImageElement>(null);
    const [useIframeApproach, setUseIframeApproach] = useState(false);
    const router = useRouter();
    const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

    if (!i18n.isInitialized) return <div>Loading...</div>;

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

            // Update connection status based on camera selection
            if (index === 0) {
                // Main camera starts in loading state
                setIsLoading(true);
            } else {
                // For placeholder cameras, always show as connected in demo
                setIsConnected(true);
                setIsLoading(false);
            }

            // End transition effect after camera has changed
            setTimeout(() => {
                setCameraTransition(false);
            }, 300);
        }, 200);
    };

    // Camera data for the multi-camera view
    const cameras = [
        { id: 1, name: `${t('Main Camera')}`, status: 'online', url: `${NEXT_PUBLIC_API_BASE_URL}/cameras/stream` },
        { id: 2, name: `${t('Side Camera')} 1`, status: 'online', url: '/layout/images/camera-placeholder-1.jpg' },
        { id: 3, name: `${t('Side Camera')} 2`, status: 'online', url: '/layout/images/camera-placeholder-2.jpg' },
        { id: 4, name: `${t('Side Camera')} 3`, status: 'online', url: '/layout/images/camera-placeholder-3.jpg' }
    ];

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
                    videoRef.current.src = `${NEXT_PUBLIC_API_BASE_URL}/cameras/stream`;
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

        // Use a fixed URL as requested by the user
        const streamUrl = `${NEXT_PUBLIC_API_BASE_URL}/cameras/stream`;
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
                            <div className="flex-1 text-left pl-6">
                                <span className="block text-blue-600 font-bold mb-1">{t('SMART CAMERA')}</span>
                                <h1 className="text-6xl font-bold mb-4 text-900">
                                    {t('Smart monitoring solution')} <br />
                                    {/* <span className="text-primary">{t('thông minh')}</span> */}
                                </h1>
                                <p className="mt-0 mb-4 text-700 line-height-3 text-xl">{t('Smart security camera system with advanced AI analysis capabilities, help protect your home and business.')}</p>

                                <div className="flex gap-3 mt-5">
                                    <Button label={t('Login')} icon="pi pi-user" onClick={handleLogin} className="p-button-raised p-button-rounded" />
                                    <Button label={t('Learn More')} icon="pi pi-info-circle" className="p-button-outlined p-button-rounded" onClick={() => document.getElementById('camera-section')?.scrollIntoView({ behavior: 'smooth' })} />
                                </div>
                            </div>

                            <div className="flex-1 relative">
                                <div className="video-container shadow-8 border-round-xl overflow-hidden">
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
                </section>

                {/* Camera Section */}
                <section id="camera-section" className="py-6 surface-section">
                    <div className="container mx-auto px-4">
                        <div className="text-center mb-5">
                            <h2 className="text-4xl font-bold mb-3 text-900">{t('Direct monitoring system')}</h2>
                            <p className="text-xl text-700 line-height-3 mb-5">{t('Watch live camera and manage your monitoring system')}</p>
                        </div>

                        <div className="grid grid-nogutter">
                            <div className="col-12 mx-auto" style={{ maxWidth: '1000px' }}>
                                {/* Camera Control Bar */}
                                <div className="flex justify-content-between align-items-center mb-2">
                                    <div className="flex align-items-center">
                                        <Badge value={isConnected ? 'ONLINE' : 'OFFLINE'} severity={isConnected ? 'success' : 'danger'} className="mr-2" />
                                        <span className="font-medium">{isLoading ? t('Connecting...') : isConnected ? t('Connection Successful') : t('Connection Lost')}</span>
                                    </div>
                                    <Button
                                        icon={showLogs ? 'pi pi-times' : 'pi pi-list'}
                                        className="p-button-rounded p-button-text p-button-sm"
                                        onClick={() => setShowLogs(!showLogs)}
                                        tooltip={showLogs ? t('Hide log') : t('Show log')}
                                        tooltipOptions={{ position: 'left' }}
                                    />
                                </div>

                                {/* Logs Panel (conditionally rendered) */}
                                {showLogs && (
                                    <div className="mb-3 surface-card p-3 border-round shadow-2 overflow-y-auto" style={{ maxHeight: '200px' }}>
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
                                <div className="video-container shadow-8 border-round-xl overflow-hidden mb-3 relative">
                                    <div className={`camera-transition-overlay ${cameraTransition ? 'active' : ''}`}></div>
                                    {isLoading ? (
                                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 z-1">
                                            <ProgressSpinner strokeWidth="4" style={{ width: '50px', height: '50px' }} />
                                            <div className="font-medium text-primary">{t('Connecting...')}</div>
                                        </div>
                                    ) : error ? (
                                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 w-4/5 md:w-2/3 z-1">
                                            <i className="pi pi-exclamation-circle text-4xl text-red-500 mb-2"></i>
                                            <Message severity="error" text={error} style={{ width: '100%' }} />
                                        </div>
                                    ) : (
                                        <div className={`camera-view ${cameraTransition ? 'transitioning' : ''}`}>
                                            {activeCamera === 0 ? (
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
                                                // For other cameras, just show the static image
                                                <img src={cameras[activeCamera].url} alt={`Camera ${activeCamera + 1}`} className="w-full h-full object-cover" />
                                            )}
                                        </div>
                                    )}

                                    <div className="absolute bottom-0 left-0 right-0 flex justify-content-between align-items-center p-3 bg-black-alpha-50">
                                        <div className="flex align-items-center gap-2">
                                            <Badge value={isConnected ? 'LIVE' : 'OFFLINE'} severity={isConnected ? 'success' : 'danger'} />
                                            <span className="text-white font-medium">{cameras[activeCamera].name}</span>
                                        </div>
                                        <div className="flex gap-2">
                                            {activeCamera === 0 && (
                                                <Button
                                                    icon={useIframeApproach ? 'pi pi-image' : 'pi pi-window-maximize'}
                                                    className="p-button-rounded p-button-text p-button-sm text-white"
                                                    onClick={() => setUseIframeApproach(!useIframeApproach)}
                                                    tooltip={useIframeApproach ? t('Switch to image mode') : t('Switch to iframe mode')}
                                                    tooltipOptions={{ position: 'top' }}
                                                />
                                            )}
                                            <Button icon="pi pi-refresh" className="p-button-rounded p-button-text p-button-sm text-white" onClick={retryLoadingImage} />
                                        </div>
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
                                                    <img src={camera.url} alt={camera.name} className="w-full h-full object-cover blur-image" />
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
                            <h2 className="text-4xl font-bold mb-3 text-900">{t('Notable Features')}</h2>
                            <p className="text-xl text-700 line-height-3 mb-6">{t('Discover the advanced features of Smart Camera system')}</p>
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
                            <h2 className="text-4xl font-bold mb-3 text-900">{t('How it works')}</h2>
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
                <section className="py-8 surface-900 text-center">
                    <div className="container mx-auto px-4">
                        <h2 className="text-4xl font-bold mb-4 text-white">{t('Start Today')}</h2>
                        <p className="text-xl text-white-alpha-70 line-height-3 mb-6 max-w-30rem mx-auto">{t('Login to fully access features and start protecting your space')}</p>
                        <Button label={t('Login')} icon="pi pi-sign-in" onClick={handleLogin} className="p-button-rounded p-button-lg" />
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
        </ClientOnly>
    );
}
