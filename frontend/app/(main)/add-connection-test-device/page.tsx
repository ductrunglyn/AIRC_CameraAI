'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

import { usePathname, useRouter } from 'next/navigation';

import { Steps } from 'primereact/steps';
import { Toast } from 'primereact/toast';

import { CreateDevice } from '@/app/api/DeviceApi';
import { Permissions } from '@/enums/permissions.enums';
import { useUserContext } from '@/layout/context/usercontext';

import TestDeviceForm from '@/layout/forms/Device/TestDeviceForm';
import DeviceInfoConfirmForm from '@/layout/forms/Device/DeviceInfoConfirmForm';
import SerialForm from '@/layout/forms/TypeOfConnect/SerialForm';
import TcpClientForm from '@/layout/forms/TypeOfConnect/TcpClientForm';
import TcpServerForm from '@/layout/forms/TypeOfConnect/TcpServerForm';
import GenericButton from '@/layout/components/GenericButton';

const AddConnection = ({ children }: any) => {
    const router = useRouter();
    const { user } = useUserContext();
    console.log('User:', user);
    const requiredPermissions = Permissions.ADD_DEVICE;
    if (!user || !user.permissions.includes(requiredPermissions) && !user?.grantAll) {
        return <div>Unauthorized</div>;
    }
    const toast = useRef<Toast>(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const pathname = usePathname();
    useEffect(() => {
        const handleBeforeUnload = () => {
            localStorage.removeItem('testDeviceFormData');
        };

        const handlePathChange = () => {
            localStorage.removeItem('testDeviceFormData');
        };

        // Xoá dữ liệu khi trang tải lại
        window.addEventListener('beforeunload', handleBeforeUnload);

        // Xoá dữ liệu khi đường dẫn thay đổi
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            handlePathChange();
        };
    }, [pathname]);

    // Sử dụng nhiều ref cho từng form
    const testDeviceFormRef = useRef<{
        validateForm: () => boolean;
        formData: {
            device_protocol: string;
            device_name: string;
            device_code: string;
            device_protocol_name: string;
            supplier: string;
            sample_type_id: string;
            sample_type_code: string;
            sample_type_name: string;
            workstation: string;
            workstation_name: string;
            warranty?: string;
        };
        setInitialData: (data: any) => void
    } | null>(null);

    const tcpServerFormRef = useRef<{
        validateForm: () => boolean;
        formData: {
            ip: string;
            port: string;
        };
        setInitialData: (data: any) => void
    } | null>(null);

    const serialFormRef = useRef<{
        validateForm: () => boolean;
        formData: {
            port: string;
            baud_rate: string;
            parity: string;
            data_bits: string;
            stop_bits: string;
        };
        setInitialData: (data: any) => void
    } | null>(null);

    const tcpClientFormRef = useRef<{
        validateForm: () => boolean;
        formData: {
            ip: string;
            port: string;
        };
        setInitialData: (data: any) => void
    } | null>(null);

    const testIndexSetRef = useRef<{
        getFormData?: () => any;
        setInitialData?: (data: any) => void
    } | null>(null);

    const checkActiveIndex = useCallback(() => {
        const paths = pathname.split('/');
        const currentPath = paths[paths.length - 1];

        switch (currentPath) {
            case 'configuration-parameters':
                setActiveIndex(1);
                break;
            case 'test-index':
                setActiveIndex(2);
                break;
            default:
                setActiveIndex(0);
                break;
        }
    }, [pathname]);

    useEffect(() => {
        checkActiveIndex();
    }, [checkActiveIndex]);

    const wizardItems = [
        { label: 'Thông tin thiết bị' },
        { label: 'Thông số cấu hình' },
        { label: 'Cấu hình chỉ số xét nghiệm' },
    ];

    const handleNext = () => {
        let isValid = true;

        // Validate từng form dựa trên activeIndex
        if (activeIndex === 0 && testDeviceFormRef.current) {
            isValid = testDeviceFormRef.current.validateForm();
        } else if (activeIndex === 1 && serialFormRef.current) {
            isValid = serialFormRef.current.validateForm();
        } else if (activeIndex === 1 && tcpClientFormRef.current) {
            isValid = tcpClientFormRef.current.validateForm();
        } else if (activeIndex === 1 && tcpServerFormRef.current) {
            isValid = tcpServerFormRef.current.validateForm();
        }

        if (!isValid) return;

        if (activeIndex < wizardItems.length - 1) {
            setActiveIndex((prevIndex) => prevIndex + 1);
        }

        // Kiểm tra cookie
        console.log('Form Data:', {
            testDevice: localStorage.getItem('testDeviceFormData'),
            serial: localStorage.getItem('serialFormData'),
        });
        console.log('Current refs:', {
            testDeviceFormRef: testDeviceFormRef.current
        });
    };

    const handleBack = () => {
        if (activeIndex > 0) {
            const prevIndex = activeIndex - 1;
            setActiveIndex(prevIndex);
            console.log('Current refs:', {
                testDeviceFormRef: testDeviceFormRef.current
            });

            // Khôi phục dữ liệu khi quay lại
            // if (prevIndex === 1 && serialFormRef.current && serialFormRef.current.setInitialData) {
            //     const serialData = localStorage.getItem('serialFormData');
            //     if (serialData) {
            //         serialFormRef.current.setInitialData(JSON.parse(serialData));
            //     }
            // } else if (prevIndex === 0 && testDeviceFormRef.current && testDeviceFormRef.current.setInitialData) {
            //     const testDeviceData = localStorage.getItem('testDeviceFormData');
            //     if (testDeviceData) {
            //         testDeviceFormRef.current.setInitialData(JSON.parse(testDeviceData));
            //     }
            // }
        }

    };

    const handleSubmit = async () => {

        const dataToSubmit = localStorage.getItem('DeviceInfo');
        console.log('Data to submit:', dataToSubmit);
        if (dataToSubmit) {
            const parsedData = JSON.parse(dataToSubmit);
            const response = await CreateDevice(parsedData);
            if (response) {
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: response.message,
                    life: 3000,
                });
                router.push('/device_managements/list_device');
            } else {
                toast.current?.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: 'Có lỗi xảy ra khi tạo thiết bị',
                    life: 3000,
                });
            }
        } else {
            alert('Hãy sửa thông tin để kết nối thành công trước khi xác nhận');
        }

    }

    const device_protocol = localStorage.getItem('device_protocol');

    return (
        <div className="card">
            <Toast ref={toast} />
            <div className="flex align-items-center gap-3">
                <i className="pi pi-sitemap" style={{ fontSize: '2rem' }}></i>
                <h2>Thêm kết nối thiết bị xét nghiệm</h2>
            </div>
            <div
                className="card flex flex-column justify-content-center h-full"
                style={{
                    height: '100vh',
                    border: '1px solid #ddd',
                    boxShadow: '0px 4px 10px rgba(0, 0, 0, 0.1)',
                    borderRadius: '8px',
                }}
            >
                <Steps
                    model={wizardItems}
                    activeIndex={activeIndex}
                    onSelect={(e) => setActiveIndex(e.index)}
                    readOnly={true}
                />
                <div style={{ padding: '10px 120px' }}>
                    {/* Render từng form dựa vào activeIndex */}
                    {/* {activeIndex === 0 && <TestDeviceForm ref={testDeviceFormRef} />}
                    {activeIndex === 1 && <SerialForm ref={serialFormRef} />}
                    {activeIndex === 2 && <TestIndexSet ref={testIndexSetRef}/>} */}
                    <div style={{ display: activeIndex === 0 ? 'block' : 'none' }}>
                        <TestDeviceForm ref={testDeviceFormRef} />
                    </div>
                    <div style={{ display: activeIndex === 1 ? 'block' : 'none' }}>
                        {device_protocol === 'tcp_client' ? (
                            <TcpClientForm ref={tcpClientFormRef} />
                        ) : device_protocol === 'tcp_server' ? (
                            <TcpServerForm ref={tcpServerFormRef} />
                        ) : (
                            <SerialForm ref={serialFormRef} />
                        )}
                        {/* <SerialForm ref={serialFormRef} /> */}
                    </div>
                    <div style={{ display: activeIndex === 2 ? 'block' : 'none' }}>
                        <DeviceInfoConfirmForm
                            protocol={localStorage.getItem('device_protocol') || ''}
                            testDeviceData={JSON.parse(localStorage.getItem('testDeviceFormData') || '{}')}
                            connectionData={localStorage.getItem('device_protocol') === 'tcp_client' ? JSON.parse(localStorage.getItem('tcpClientFormData') || '{}') : localStorage.getItem('device_protocol') === 'tcp_server' ? JSON.parse(localStorage.getItem('tcpServerFormData') || '{}') : JSON.parse(localStorage.getItem('serialFormData') || '{}')}
                        />
                    </div>
                </div>
                <div className="flex justify-content-between mt-4" style={{ padding: '0 140px' }}>
                    <GenericButton
                        label="Quay lại"
                        className="p-button p-component"
                        onClick={handleBack}
                        disabled={activeIndex === 0}
                    />
                    <GenericButton
                        label={activeIndex === wizardItems.length - 1 ? 'Xác nhận' : 'Tiếp tục'}
                        className="p-button p-component"
                        onClick={activeIndex === wizardItems.length - 1 ? handleSubmit : handleNext}
                        disabled={activeIndex === wizardItems.length}
                    />
                </div>
            </div>
        </div>
    );
};

export default AddConnection;