"use client"
import React, { useRef, useState, useEffect } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from 'face-api.js';
import { Card } from 'primereact/card';
import { Button } from 'primereact/button';
import { ProgressBar } from 'primereact/progressbar';
import { Toast } from 'primereact/toast';
import { Dialog } from 'primereact/dialog';
import { Image } from 'primereact/image';
import { Panel } from 'primereact/panel';
import { Divider } from 'primereact/divider';
import { Message } from 'primereact/message';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Galleria } from 'primereact/galleria';
import { InputText } from 'primereact/inputtext';
import { Calendar } from 'primereact/calendar';
import { Dropdown } from 'primereact/dropdown';
import { InputMask } from 'primereact/inputmask';
import { classNames } from 'primereact/utils';
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';

interface FaceImage {
    direction: string;
    image: string;
    captured: boolean;
}

interface UserInfo {
    fullName: string;
    birthDate: Date | null;
    email: string;
    phone: string;
    address: string;
    position: any;
}

interface Position {
    name: string;
    code: string;
}

const FaceCaptureComponent: React.FC = () => {
    const webcamRef = useRef<Webcam>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const toast = useRef<Toast>(null);
    const galleria = useRef<any>(null);
    const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);

    const [isModelLoading, setIsModelLoading] = useState<boolean>(true);
    const [currentDirection, setCurrentDirection] = useState<string>('Chưa xác định');
    const [captureEnabled, setCaptureEnabled] = useState<boolean>(false);
    const [showPreview, setShowPreview] = useState<boolean>(false);
    const [captureProgress, setCaptureProgress] = useState<number>(0);
    const [isCapturing, setIsCapturing] = useState<boolean>(false);
    const [activeIndex, setActiveIndex] = useState<number>(0);
    const [lastCapturedDirection, setLastCapturedDirection] = useState<string | null>(null);
    const [debugValues, setDebugValues] = useState<any>({});
    const [lastCaptureTime, setLastCaptureTime] = useState<number>(0);
    const [submitted, setSubmitted] = useState<boolean>(false);
    const [showConfirmDialog, setShowConfirmDialog] = useState<boolean>(false);

    // Danh sách các vị trí công việc mẫu
    const positions: Position[] = [
        { name: 'Giám đốc', code: 'GD' },
        { name: 'Trưởng phòng', code: 'TP' },
        { name: 'Nhân viên kinh doanh', code: 'NVKD' },
        { name: 'Nhân viên kỹ thuật', code: 'NVKT' },
        { name: 'Nhân viên hành chính', code: 'NVHC' },
        { name: 'Kế toán', code: 'KT' },
        { name: 'Thư ký', code: 'TK' },
        { name: 'Chuyên viên IT', code: 'IT' },
        { name: 'Nhân viên marketing', code: 'MKT' },
        { name: 'Nhân viên nhân sự', code: 'HR' }
    ];

    // Thông tin người dùng
    const [userInfo, setUserInfo] = useState<UserInfo>({
        fullName: '',
        birthDate: null,
        email: '',
        phone: '',
        address: '',
        position: null
    });

    // Các ngưỡng nhận diện hướng mặt - điều chỉnh cho dễ nhận diện hơn
    const thresholds = {
        eyeDiff: 3,       // Giảm từ 5 xuống 3
        jawDiff: 10,      // Giảm từ 15 xuống 10
        noseDiff: 8,      // Giảm từ 10 xuống 8
        captureDelay: 1000 // Thời gian chờ giữa các lần chụp (1 giây)
    };

    const [faceImages, setFaceImages] = useState<FaceImage[]>([
        { direction: 'Thẳng', image: '', captured: false },
        { direction: 'Trái', image: '', captured: false },
        { direction: 'Phải', image: '', captured: false },
        { direction: 'Lên', image: '', captured: false },
        { direction: 'Xuống', image: '', captured: false }
    ]);

    // Hàm tải các mô hình nhận diện khuôn mặt
    useEffect(() => {
        const loadModels = async () => {
            try {
                setIsModelLoading(true);

                // Đường dẫn đến thư mục chứa các mô hình
                const MODEL_URL = '/models/face-api';

                // Tải các mô hình cần thiết
                await Promise.all([
                    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
                    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
                    faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
                ]);

                setIsModelLoading(false);
                setCaptureEnabled(true);

                toast.current?.show({
                    severity: 'success',
                    summary: 'Sẵn sàng',
                    detail: 'Đã tải xong các mô hình nhận diện khuôn mặt',
                    life: 3000
                });

            } catch (error) {
                console.error('Lỗi khi tải mô hình:', error);
                toast.current?.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: 'Không thể tải các mô hình nhận diện khuôn mặt',
                    life: 5000
                });
            }
        };

        loadModels();

        // Cleanup function
        return () => {
            if (detectionIntervalRef.current) {
                clearInterval(detectionIntervalRef.current);
            }
        };
    }, []);

    // Theo dõi sự thay đổi của isCapturing để bắt đầu/dừng phát hiện khuôn mặt
    useEffect(() => {
        if (isCapturing) {
            startFaceDetection();
        } else if (detectionIntervalRef.current) {
            clearInterval(detectionIntervalRef.current);
            detectionIntervalRef.current = null;
        }

        return () => {
            if (detectionIntervalRef.current) {
                clearInterval(detectionIntervalRef.current);
            }
        };
    }, [isCapturing]);

    // Hàm bắt đầu phát hiện khuôn mặt
    const startFaceDetection = () => {
        // Xóa interval cũ nếu có
        if (detectionIntervalRef.current) {
            clearInterval(detectionIntervalRef.current);
        }

        // Tạo interval mới với thời gian dài hơn (200ms thay vì 100ms)
        detectionIntervalRef.current = setInterval(async () => {
            if (
                webcamRef.current &&
                webcamRef.current.video &&
                webcamRef.current.video.readyState === 4
            ) {
                const video = webcamRef.current.video;

                try {
                    // Phát hiện khuôn mặt và các điểm mốc
                    const detections = await faceapi
                        .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
                        .withFaceLandmarks();

                    if (detections && detections.length > 0) {
                        const detection = detections[0];
                        const landmarks = detection.landmarks;
                        const jawOutline = landmarks.getJawOutline();
                        const nose = landmarks.getNose();
                        const leftEye = landmarks.getLeftEye();
                        const rightEye = landmarks.getRightEye();

                        // Tính toán các tham số để xác định hướng khuôn mặt
                        const jawLeft = jawOutline[0];
                        const jawRight = jawOutline[16];
                        const noseTop = nose[0];
                        const noseBottom = nose[6];
                        const leftEyeCenter = leftEye[0];
                        const rightEyeCenter = rightEye[0];

                        // Xác định hướng khuôn mặt dựa trên vị trí tương đối của các điểm mốc
                        const eyeDiff = Math.abs(leftEyeCenter.y - rightEyeCenter.y);
                        const jawDiff = jawLeft.x - jawRight.x;
                        const noseDiff = noseTop.y - noseBottom.y;

                        // Lưu giá trị debug
                        setDebugValues({
                            eyeDiff: eyeDiff.toFixed(2),
                            jawDiff: jawDiff.toFixed(2),
                            noseDiff: noseDiff.toFixed(2)
                        });

                        let direction = 'Thẳng';

                        // Logic xác định hướng mặt với ngưỡng đã điều chỉnh
                        if (eyeDiff > thresholds.eyeDiff && jawDiff > thresholds.jawDiff) {
                            direction = 'Trái';
                        } else if (eyeDiff > thresholds.eyeDiff && jawDiff < -thresholds.jawDiff) {
                            direction = 'Phải';
                        } else if (noseDiff < -thresholds.noseDiff) {
                            direction = 'Lên';
                        } else if (noseDiff > thresholds.noseDiff) {
                            direction = 'Xuống';
                        } else {
                            direction = 'Thẳng';
                        }

                        setCurrentDirection(direction);

                        // Tự động chụp nếu đang trong quá trình chụp
                        if (isCapturing) {
                            const currentTime = Date.now();
                            const timeSinceLastCapture = currentTime - lastCaptureTime;

                            // Tìm ảnh cần chụp
                            const imageToCapture = faceImages.find(
                                img => img.direction === direction && !img.captured
                            );

                            // Chỉ chụp nếu hướng hiện tại chưa được chụp và đã qua thời gian chờ
                            if (imageToCapture && timeSinceLastCapture > thresholds.captureDelay) {
                                console.log(`Đang chụp hướng: ${direction}`);
                                captureImage(direction);
                                setLastCaptureTime(currentTime);
                            }
                        }
                    } else {
                        setCurrentDirection('Không phát hiện khuôn mặt');
                        setDebugValues({});
                    }
                } catch (error) {
                    console.error('Lỗi khi phát hiện khuôn mặt:', error);
                }
            }
        }, 200); // Tăng thời gian giữa các lần phát hiện lên 200ms

        return () => {
            if (detectionIntervalRef.current) {
                clearInterval(detectionIntervalRef.current);
            }
        };
    };

    // Hàm chụp ảnh khuôn mặt
    const captureImage = (direction: string) => {
        if (webcamRef.current) {
            const imageSrc = webcamRef.current.getScreenshot();

            if (imageSrc) {
                console.log(`Đã chụp ảnh hướng: ${direction}`);

                // Cập nhật mảng ảnh
                const updatedImages = faceImages.map(img =>
                    img.direction === direction ? { ...img, image: imageSrc, captured: true } : img
                );

                setFaceImages(updatedImages);
                setLastCapturedDirection(direction);

                // Tìm index của ảnh vừa chụp để cập nhật activeIndex cho Galleria
                const capturedIndex = updatedImages.findIndex(img => img.direction === direction);
                if (capturedIndex !== -1) {
                    setActiveIndex(capturedIndex);
                }

                // Tính toán tiến trình
                const capturedCount = updatedImages.filter(img => img.captured).length;
                const progress = Math.floor((capturedCount / updatedImages.length) * 100);
                setCaptureProgress(progress);

                // Hiển thị thông báo
                toast.current?.show({
                    severity: 'info',
                    summary: 'Đã chụp',
                    detail: `Đã chụp ảnh khuôn mặt hướng ${direction}`,
                    life: 2000
                });

                // Kiểm tra nếu đã chụp đủ các góc
                if (capturedCount === updatedImages.length) {
                    setIsCapturing(false);
                    setCaptureProgress(100);
                    toast.current?.show({
                        severity: 'success',
                        summary: 'Hoàn thành',
                        detail: 'Đã chụp đủ các góc khuôn mặt',
                        life: 3000
                    });
                }
            }
        }
    };

    // Hàm bắt đầu quá trình chụp tự động
    const startCapturing = () => {
        // Reset lại trạng thái
        const resetImages = faceImages.map(img => ({ ...img, image: '', captured: false }));
        setFaceImages(resetImages);
        setCaptureProgress(0);
        setLastCapturedDirection(null);
        setLastCaptureTime(0);

        // Bắt đầu quá trình chụp
        setIsCapturing(true);

        toast.current?.show({
            severity: 'info',
            summary: 'Bắt đầu chụp',
            detail: 'Vui lòng quay mặt theo hướng dẫn để chụp tự động',
            life: 3000
        });
    };

    // Hàm dừng quá trình chụp
    const stopCapturing = () => {
        setIsCapturing(false);
        if (detectionIntervalRef.current) {
            clearInterval(detectionIntervalRef.current);
            detectionIntervalRef.current = null;
        }

        toast.current?.show({
            severity: 'warn',
            summary: 'Đã dừng',
            detail: 'Quá trình chụp đã bị dừng',
            life: 3000
        });
    };

    // Hàm hiển thị xem trước các ảnh đã chụp
    const showImagePreview = () => {
        setShowPreview(true);
    };

    // Hàm xóa tất cả ảnh đã chụp
    const clearAllImages = () => {
        const resetImages = faceImages.map(img => ({ ...img, image: '', captured: false }));
        setFaceImages(resetImages);
        setCaptureProgress(0);
        setShowPreview(false);
        setLastCapturedDirection(null);

        toast.current?.show({
            severity: 'info',
            summary: 'Đã xóa',
            detail: 'Đã xóa tất cả ảnh đã chụp',
            life: 3000
        });
    };

    // Hàm tải xuống tất cả ảnh đã chụp
    const downloadAllImages = () => {
        faceImages.forEach(img => {
            if (img.image) {
                const link = document.createElement('a');
                link.href = img.image;
                link.download = `face_${img.direction}.jpg`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        });

        toast.current?.show({
            severity: 'success',
            summary: 'Tải xuống',
            detail: 'Đang tải xuống các ảnh đã chụp',
            life: 3000
        });
    };

    // Hàm chụp thủ công một góc mặt cụ thể
    const captureSpecificDirection = (direction: string) => {
        if (webcamRef.current) {
            const imageSrc = webcamRef.current.getScreenshot();

            if (imageSrc) {
                // Cập nhật mảng ảnh
                const updatedImages = faceImages.map(img =>
                    img.direction === direction ? { ...img, image: imageSrc, captured: true } : img
                );

                setFaceImages(updatedImages);
                setLastCapturedDirection(direction);

                // Tìm index của ảnh vừa chụp để cập nhật activeIndex cho Galleria
                const capturedIndex = updatedImages.findIndex(img => img.direction === direction);
                if (capturedIndex !== -1) {
                    setActiveIndex(capturedIndex);
                }

                // Tính toán tiến trình
                const capturedCount = updatedImages.filter(img => img.captured).length;
                const progress = Math.floor((capturedCount / updatedImages.length) * 100);
                setCaptureProgress(progress);

                // Hiển thị thông báo
                toast.current?.show({
                    severity: 'info',
                    summary: 'Đã chụp thủ công',
                    detail: `Đã chụp ảnh khuôn mặt hướng ${direction}`,
                    life: 2000
                });
            }
        }
    };

    // Hàm xử lý thay đổi thông tin người dùng
    const handleUserInfoChange = (e: any, field: keyof UserInfo) => {
        const value = e.target && e.target.value !== undefined ? e.target.value : e.value;
        setUserInfo(prev => ({ ...prev, [field]: value }));
    };

    // Hàm kiểm tra form hợp lệ
    const isFormValid = () => {
        return (
            userInfo.fullName.trim() !== '' &&
            userInfo.birthDate !== null &&
            userInfo.email.trim() !== '' &&
            userInfo.phone.trim() !== '' &&
            userInfo.address.trim() !== '' &&
            userInfo.position !== null
        );
    };

    // Hàm xử lý gửi form
    const handleSubmit = () => {
        setSubmitted(true);

        if (isFormValid()) {
            // Kiểm tra xem đã chụp đủ ảnh chưa
            const capturedCount = faceImages.filter(img => img.captured).length;

            if (capturedCount === faceImages.length) {
                // Hiển thị dialog xác nhận
                setShowConfirmDialog(true);
            } else {
                toast.current?.show({
                    severity: 'warn',
                    summary: 'Thiếu ảnh',
                    detail: 'Vui lòng chụp đủ 5 góc khuôn mặt trước khi lưu',
                    life: 3000
                });
            }
        } else {
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Vui lòng điền đầy đủ thông tin',
                life: 3000
            });
        }
    };

    // Hàm lưu thông tin
    const saveUserInfo = () => {
        // Gửi dữ liệu đi (tạm thời chỉ log ra console)
        console.log('Thông tin người dùng:', userInfo);
        console.log('Ảnh khuôn mặt:', faceImages);

        toast.current?.show({
            severity: 'success',
            summary: 'Lưu thành công',
            detail: 'Thông tin người dùng và ảnh khuôn mặt đã được lưu',
            life: 3000
        });

        setShowConfirmDialog(false);
    };

    // Template cho item trong Galleria
    const itemTemplate = (item: FaceImage) => {
        return (
            <div className="flex justify-content-center">
                {item.captured ? (
                    <Image
                        src={item.image}
                        alt={`Ảnh mặt hướng ${item.direction}`}
                        imageClassName="w-full"
                        preview
                        pt={{ image: { className: 'max-h-20rem object-contain' } }}
                    />
                ) : (
                    <div className="flex flex-column align-items-center justify-content-center" style={{ height: '250px' }}>
                        <i className="pi pi-camera text-6xl text-gray-300 mb-3"></i>
                        <span className="text-gray-500">Chưa có ảnh</span>
                    </div>
                )}
            </div>
        );
    };

    // Template cho thumbnail trong Galleria
    const thumbnailTemplate = (item: FaceImage) => {
        return (
            <div className="flex flex-column align-items-center p-1">
                {item.captured ? (
                    <img
                        src={item.image}
                        alt={item.direction}
                        style={{ width: '70px', height: '70px', objectFit: 'cover' }}
                        className="border-round shadow-1"
                    />
                ) : (
                    <div className="flex align-items-center justify-content-center bg-gray-100 border-round" style={{ width: '70px', height: '70px' }}>
                        <i className="pi pi-camera text-gray-500"></i>
                    </div>
                )}
                <span className="text-sm mt-1">{item.direction}</span>
            </div>
        );
    };

    // Template cho caption trong Galleria
    const captionTemplate = (item: FaceImage) => {
        return (
            <div className="flex flex-column align-items-center py-2">
                <h4 className="mb-1 text-xl">Hướng: {item.direction}</h4>
                <div className="flex gap-2 mt-2">
                    <Button
                        icon="pi pi-camera"
                        label="Chụp lại"
                        size="small"
                        onClick={() => captureSpecificDirection(item.direction)}
                        disabled={isCapturing || isModelLoading}
                    />
                    {item.captured && (
                        <Button
                            icon="pi pi-download"
                            label="Tải xuống"
                            size="small"
                            severity="success"
                            onClick={() => {
                                const link = document.createElement('a');
                                link.href = item.image;
                                link.download = `face_${item.direction}.jpg`;
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }}
                        />
                    )}
                </div>
            </div>
        );
    };

    // Render giao diện
    return (
        <div className="p-d-flex p-flex-column p-ai-center">
            <Toast ref={toast} />

            <div className="grid">
                <div className="col-12">
                    <Card title="Hệ thống chụp ảnh khuôn mặt tự động" className="shadow-4">
                        <div className="grid">
                            <div className="col-12 md:col-7">
                                <div className="relative" style={{ height: '480px' }}>
                                    {isModelLoading ? (
                                        <div className="flex align-items-center justify-content-center h-full">
                                            <ProgressSpinner style={{ width: '50px', height: '50px' }} />
                                            <p className="ml-3">Đang tải mô hình nhận diện khuôn mặt...</p>
                                        </div>
                                    ) : (
                                        <>
                                            <Webcam
                                                audio={false}
                                                ref={webcamRef}
                                                screenshotFormat="image/jpeg"
                                                videoConstraints={{
                                                    width: 640,
                                                    height: 480,
                                                    facingMode: "user"
                                                }}
                                                className="border-round shadow-4"
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                            <canvas ref={canvasRef} style={{ position: 'absolute', top: 0, left: 0 }} />

                                            <div className="absolute bottom-0 left-0 right-0 p-3 bg-black-alpha-50">
                                                <div className="flex align-items-center justify-content-between">
                                                    <span className="text-white font-bold">
                                                        <i className="pi pi-compass mr-2"></i>
                                                        Hướng mặt: {currentDirection}
                                                    </span>
                                                    {isCapturing && (
                                                        <div className="flex align-items-center">
                                                            <i className="pi pi-camera text-white mr-2"></i>
                                                            <span className="text-white">Đang chụp tự động...</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>

                                {/* Hiển thị thông tin debug */}
                                {isCapturing && Object.keys(debugValues).length > 0 && (
                                    <div className="mt-2 p-2 border-1 border-round text-sm">
                                        <h5 className="mt-0 mb-2">Thông tin debug:</h5>
                                        <div className="grid">
                                            <div className="col-4">
                                                <span className="font-medium">Độ lệch mắt:</span> {debugValues.eyeDiff}
                                                <br />
                                                <span className="text-xs text-500">(Ngưỡng: {thresholds.eyeDiff})</span>
                                            </div>
                                            <div className="col-4">
                                                <span className="font-medium">Độ lệch hàm:</span> {debugValues.jawDiff}
                                                <br />
                                                <span className="text-xs text-500">(Ngưỡng: ±{thresholds.jawDiff})</span>
                                            </div>
                                            <div className="col-4">
                                                <span className="font-medium">Độ lệch mũi:</span> {debugValues.noseDiff}
                                                <br />
                                                <span className="text-xs text-500">(Ngưỡng: ±{thresholds.noseDiff})</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Form thông tin người dùng */}
                                <div className="mt-3">
                                    <Panel header="Thông tin người dùng">
                                        <div className="grid formgrid p-fluid">
                                            <div className="field col-12 md:col-6 mb-3">
                                                <label htmlFor="fullName" className="font-medium mb-2 block">Họ và tên <span className="text-red-500">*</span></label>
                                                <InputText
                                                    id="fullName"
                                                    value={userInfo.fullName}
                                                    onChange={(e) => handleUserInfoChange(e, 'fullName')}
                                                    className={classNames({ 'p-invalid': submitted && !userInfo.fullName.trim() })}
                                                    placeholder="Nhập họ và tên"
                                                />
                                                {submitted && !userInfo.fullName.trim() && (
                                                    <small className="p-error block mt-1">Họ và tên là bắt buộc</small>
                                                )}
                                            </div>

                                            <div className="field col-12 md:col-6 mb-3">
                                                <label htmlFor="birthDate" className="font-medium mb-2 block">Ngày sinh <span className="text-red-500">*</span></label>
                                                <Calendar
                                                    id="birthDate"
                                                    value={userInfo.birthDate}
                                                    onChange={(e) => handleUserInfoChange(e, 'birthDate')}
                                                    showIcon
                                                    dateFormat="dd/mm/yy"
                                                    placeholder="Chọn ngày sinh"
                                                    className={classNames({ 'p-invalid': submitted && !userInfo.birthDate })}
                                                    maxDate={new Date()}
                                                />
                                                {submitted && !userInfo.birthDate && (
                                                    <small className="p-error block mt-1">Ngày sinh là bắt buộc</small>
                                                )}
                                            </div>

                                            <div className="field col-12 md:col-6 mb-3">
                                                <label htmlFor="email" className="font-medium mb-2 block">Email <span className="text-red-500">*</span></label>
                                                <InputText
                                                    id="email"
                                                    value={userInfo.email}
                                                    onChange={(e) => handleUserInfoChange(e, 'email')}
                                                    className={classNames({ 'p-invalid': submitted && !userInfo.email.trim() })}
                                                    placeholder="Nhập địa chỉ email"
                                                    type="email"
                                                />
                                                {submitted && !userInfo.email.trim() && (
                                                    <small className="p-error block mt-1">Email là bắt buộc</small>
                                                )}
                                            </div>

                                            <div className="field col-12 md:col-6 mb-3">
                                                <label htmlFor="phone" className="font-medium mb-2 block">Số điện thoại <span className="text-red-500">*</span></label>
                                                <InputMask
                                                    id="phone"
                                                    value={userInfo.phone}
                                                    onChange={(e) => handleUserInfoChange(e, 'phone')}
                                                    mask="9999-999-999"
                                                    placeholder="VD: 0912-345-678"
                                                    className={classNames({ 'p-invalid': submitted && !userInfo.phone.trim() })}
                                                />
                                                {submitted && !userInfo.phone.trim() && (
                                                    <small className="p-error block mt-1">Số điện thoại là bắt buộc</small>
                                                )}
                                            </div>

                                            <div className="field col-12 md:col-6 mb-3">
                                                <label htmlFor="address" className="font-medium mb-2 block">Địa chỉ <span className="text-red-500">*</span></label>
                                                <InputText
                                                    id="address"
                                                    value={userInfo.address}
                                                    onChange={(e) => handleUserInfoChange(e, 'address')}
                                                    className={classNames({ 'p-invalid': submitted && !userInfo.address.trim() })}
                                                    placeholder="Nhập địa chỉ"
                                                />
                                                {submitted && !userInfo.address.trim() && (
                                                    <small className="p-error block mt-1">Địa chỉ là bắt buộc</small>
                                                )}
                                            </div>

                                            <div className="field col-12 md:col-6 mb-3">
                                                <label htmlFor="position" className="font-medium mb-2 block">Vị trí công việc <span className="text-red-500">*</span></label>
                                                <Dropdown
                                                    id="position"
                                                    value={userInfo.position}
                                                    onChange={(e) => handleUserInfoChange(e, 'position')}
                                                    options={positions}
                                                    optionLabel="name"
                                                    placeholder="Chọn vị trí công việc"
                                                    className={classNames({ 'p-invalid': submitted && !userInfo.position })}
                                                    filter
                                                />
                                                {submitted && !userInfo.position && (
                                                    <small className="p-error block mt-1">Vị trí công việc là bắt buộc</small>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex justify-content-end mt-3">
                                            <Button
                                                label="Lưu thông tin"
                                                icon="pi pi-save"
                                                severity="success"
                                                onClick={handleSubmit}
                                                disabled={isCapturing}
                                            />
                                        </div>
                                    </Panel>
                                </div>
                            </div>

                            <div className="col-12 md:col-5">
                                <Panel header="Thông tin chụp ảnh">
                                    <div className="mb-3">
                                        <Message
                                            severity={currentDirection === 'Không phát hiện khuôn mặt' ? 'warn' : 'info'}
                                            text={`Trạng thái: ${currentDirection}`}
                                        />
                                    </div>

                                    <h4>Tiến trình chụp ảnh</h4>
                                    <ProgressBar value={captureProgress} showValue />

                                    {/* Hiển thị ảnh đã chụp mới nhất */}
                                    <div className="mt-4 mb-4">
                                        <h4>Ảnh mới nhất đã chụp</h4>
                                        {lastCapturedDirection ? (
                                            <div className="flex flex-column align-items-center mt-2">
                                                <small className="mb-2 text-primary font-medium">Hướng: {lastCapturedDirection}</small>
                                                <div className="border-1 border-round overflow-hidden" style={{ maxWidth: '200px' }}>
                                                    <Image
                                                        src={faceImages.find(img => img.direction === lastCapturedDirection)?.image}
                                                        alt={`Ảnh mặt hướng ${lastCapturedDirection}`}
                                                        width="100%"
                                                        preview
                                                    />
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex align-items-center justify-content-center p-3 bg-gray-100 border-round">
                                                <i className="pi pi-image text-gray-500 mr-2"></i>
                                                <span className="text-gray-500">Chưa có ảnh nào được chụp</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="mt-4">
                                        <h4>Trạng thái các góc chụp</h4>
                                        <ul className="list-none p-0 m-0">
                                            {faceImages.map((img, index) => (
                                                <li key={index} className="flex align-items-center p-2 border-bottom-1 border-300">
                                                    <i className={`pi ${img.captured ? 'pi-check-circle text-green-500' : 'pi-circle-fill text-gray-400'} mr-2`}></i>
                                                    <span className="font-medium">{img.direction}</span>
                                                    {img.captured ? (
                                                        <Button
                                                            icon="pi pi-camera"
                                                            className="p-button-rounded p-button-text p-button-sm ml-auto"
                                                            tooltip="Chụp lại"
                                                            onClick={() => captureSpecificDirection(img.direction)}
                                                            disabled={isCapturing}
                                                        />
                                                    ) : (
                                                        <Button
                                                            icon="pi pi-camera"
                                                            className="p-button-rounded p-button-outlined p-button-sm ml-auto"
                                                            tooltip="Chụp thủ công"
                                                            onClick={() => captureSpecificDirection(img.direction)}
                                                            disabled={isCapturing}
                                                        />
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <Divider />

                                    <div className="flex flex-wrap gap-2 justify-content-between">
                                        {isCapturing ? (
                                            <Button
                                                label="Dừng chụp"
                                                icon="pi pi-times"
                                                severity="warning"
                                                onClick={stopCapturing}
                                            />
                                        ) : (
                                            <Button
                                                label="Bắt đầu chụp tự động"
                                                icon="pi pi-camera"
                                                disabled={!captureEnabled || isModelLoading}
                                                onClick={startCapturing}
                                            />
                                        )}

                                        <Button
                                            label="Xem tất cả ảnh"
                                            icon="pi pi-images"
                                            severity="info"
                                            disabled={faceImages.filter(img => img.captured).length === 0}
                                            onClick={showImagePreview}
                                        />

                                        <Button
                                            label="Xóa tất cả"
                                            icon="pi pi-trash"
                                            severity="danger"
                                            disabled={faceImages.filter(img => img.captured).length === 0}
                                            onClick={clearAllImages}
                                        />

                                        <Button
                                            label="Tải xuống ảnh"
                                            icon="pi pi-download"
                                            severity="success"
                                            disabled={faceImages.filter(img => img.captured).length === 0}
                                            onClick={downloadAllImages}
                                        />
                                    </div>
                                </Panel>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            {/* Galleria hiển thị xem trước ảnh */}
            <Dialog
                header="Xem tất cả ảnh đã chụp"
                visible={showPreview}
                style={{ width: '90%', maxWidth: '1000px' }}
                onHide={() => setShowPreview(false)}
                maximizable
            >
                <div className="card">
                    <Galleria
                        ref={galleria}
                        value={faceImages}
                        numVisible={5}
                        item={itemTemplate}
                        thumbnail={thumbnailTemplate}
                        caption={captionTemplate}
                        activeIndex={activeIndex}
                        onItemChange={(e) => setActiveIndex(e.index)}
                        showThumbnails
                        showItemNavigators
                        showItemNavigatorsOnHover
                        circular
                        autoPlay={false}
                        transitionInterval={3000}
                        pt={{
                            content: { className: 'flex justify-content-center' },
                            item: { className: 'h-20rem flex justify-content-center' }
                        }}
                    />
                </div>

                <div className="flex justify-content-end mt-3">
                    <Button
                        label="Tải xuống tất cả"
                        icon="pi pi-download"
                        onClick={downloadAllImages}
                        disabled={faceImages.filter(img => img.captured).length === 0}
                        className="mr-2"
                    />
                    <Button
                        label="Đóng"
                        icon="pi pi-times"
                        severity="secondary"
                        onClick={() => setShowPreview(false)}
                    />
                </div>
            </Dialog>

            {/* Hướng dẫn sử dụng */}
            <Dialog
                header="Hướng dẫn sử dụng"
                visible={isCapturing && faceImages.filter(img => img.captured).length === 0}
                style={{ width: '50%', maxWidth: '500px' }}
                onHide={() => { }}
                closable={false}
                modal={false}
                position="bottom-right"
                draggable={false}
            >
                <div className="p-3">
                    <h3 className="mt-0 mb-3">Cách chụp ảnh tự động:</h3>
                    <ol className="m-0 pl-3">
                        <li className="mb-2">Đảm bảo khuôn mặt của bạn được nhìn thấy rõ trong khung hình</li>
                        <li className="mb-2">Xoay mặt theo các hướng <strong>Thẳng, Trái, Phải, Lên, Xuống</strong></li>
                        <li className="mb-2">Giữ nguyên mỗi hướng trong khoảng 1-2 giây để hệ thống nhận diện và chụp</li>
                        <li className="mb-2">Quan sát phần "Ảnh mới nhất đã chụp" để biết ảnh nào đã được chụp</li>
                        <li className="mb-2">Tiếp tục xoay mặt cho đến khi chụp đủ 5 hướng</li>
                    </ol>
                    <p className="mt-3 mb-0 text-primary">
                        <i className="pi pi-info-circle mr-2"></i>
                        Bạn có thể nhấn "Dừng chụp" bất cứ lúc nào và chụp thủ công các góc còn lại.
                    </p>
                </div>
            </Dialog>

            {/* Dialog xác nhận lưu thông tin */}
            <Dialog
                header="Xác nhận lưu thông tin"
                visible={showConfirmDialog}
                style={{ width: '450px' }}
                onHide={() => setShowConfirmDialog(false)}
                footer={
                    <div>
                        <Button label="Hủy" icon="pi pi-times" severity="secondary" onClick={() => setShowConfirmDialog(false)} className="mr-2" />
                        <Button label="Xác nhận" icon="pi pi-check" severity="success" onClick={saveUserInfo} />
                    </div>
                }
            >
                <div className="flex flex-column align-items-center">
                    <i className="pi pi-check-circle text-green-500" style={{ fontSize: '5rem' }}></i>
                    <h3>Thông tin đã đầy đủ</h3>
                    <p className="text-center">
                        Bạn đã nhập đầy đủ thông tin và chụp đủ các góc mặt.
                        Bạn có muốn lưu thông tin này không?
                    </p>
                </div>
            </Dialog>
        </div>
    );
};

export default FaceCaptureComponent;
