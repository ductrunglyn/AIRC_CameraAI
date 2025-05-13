import React, { useEffect, useState, useRef } from 'react';

// API services
import { DisconnectDevice, GetDeviceById } from '@/app/api/DeviceApi';
import { TestConnect } from '@/app/api/TestConnectApi';

// PrimeReact components
import { Toast } from 'primereact/toast';
import { Button } from 'primereact/button';

// Enums
import { DeviceStatus } from '@/enums/device.enum';

type SerialConfig = {
    port: string;
    baud_rate: number;
    parity: number;
    data_bits: number;
    stop_bits: number;
};

type TcpConfig = {
    ip_address: string;
    port: number;
};

type TechnicalLink = {
    serial?: SerialConfig;
    tcp_client?: TcpConfig;
    tcp_server?: TcpConfig;
};

type DeviceData = {
    device_code: string;
    device_name: string;
    supplier: string;
    device_protocol: 'serial' | 'tcp_client' | 'tcp_server';
    technical_link: TechnicalLink;
    workstation: {
        _id: string;
        name: string;
        workstation_link: string;
        status: string;
    };
    status: string;
    sample_type_code: {
        _id: string;
        sample_type_code: string;
        type_name: string;
        storage_conditions: string;
    };
    sample_type_id: string;
    createdAt: string;
    updatedAt: string;
};

type DeviceDetailFormProps = {
    id: string;
};

export default function DeviceDetailForm({ id }: DeviceDetailFormProps) {
    const [deviceData, setDeviceData] = useState<DeviceData | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [connectionStatus, setConnectionStatus] = useState<boolean | null>(null);
    const [connectMessage, setConnectMessage] = useState<string | null>(null);

    const toast = useRef<Toast>(null);
    const resultRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        async function fetchData() {
            setLoading(true);
            setError(null);
            try {
                const response = await GetDeviceById(id);
                if (response.success) {
                    setDeviceData(response.data);
                } else {
                    setError('Không thể tải dữ liệu thiết bị');
                }
            } catch (error) {
                console.error('Error fetching device data:', error);
                setError('Đã xảy ra lỗi khi tải dữ liệu');
            } finally {
                setLoading(false);
            }
        }
        fetchData();
    }, [id]);

    const handleConnect = async () => {
        if (!deviceData) return;

        const dataToTestConnect = {
            device_name: deviceData.device_name,
            device_code: deviceData.device_code,
            device_type: 'Labo',
            device_protocol: deviceData.device_protocol,
            supplier: deviceData.supplier,
            status: deviceData.status,
            technical_link:
                deviceData.device_protocol === 'tcp_client'
                    ? {
                        tcp_client: {
                            ip_address: deviceData.technical_link.tcp_client?.ip_address || '',
                            port: deviceData.technical_link.tcp_client?.port || 0
                        }
                    }
                    : deviceData.device_protocol === 'tcp_server'
                        ? {
                            tcp_server: {
                                ip_address: deviceData.technical_link.tcp_server?.ip_address || '',
                                port: deviceData.technical_link.tcp_server?.port || 0
                            }
                        }
                        : {
                            serial: {
                                port: deviceData.technical_link.serial?.port || '',
                                baud_rate: deviceData.technical_link.serial?.baud_rate || 0,
                                parity: deviceData.technical_link.serial?.parity || 0,
                                data_bits: deviceData.technical_link.serial?.data_bits || 0,
                                stop_bits: deviceData.technical_link.serial?.stop_bits || 0
                            }
                        },
            sample_type_id: deviceData.sample_type_code._id,
            workstation: deviceData.workstation._id
        };

        try {
            const response = await TestConnect(dataToTestConnect);
            console.log('Kết quả API:', response);

            if (response.success) {
                setConnectionStatus(true);
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: response.message,
                    life: 3000
                });
            } else {
                setConnectionStatus(false);
                toast.current?.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: response.message,
                    life: 3000
                });
            }
            setConnectMessage(response.message);
            resultRef.current?.scrollIntoView({ behavior: 'smooth' });
        } catch (error) {
            console.error('Lỗi khi kiểm tra kết nối:', error);
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Đã xảy ra lỗi khi kiểm tra kết nối',
                life: 3000
            });
        }
    };

    const handleClose = async () => {
        try {
            const response = await DisconnectDevice(id);
            if (response.success) {
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: response.message,
                    life: 3000
                });
            } else {
                console.error('Lỗi khi đóng kết nối:', response.message);
                toast.current?.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: response.message,
                    life: 3000
                });
            }
        } catch (error) {
            console.error('Lỗi khi đóng kết nối:', error);
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Đã xảy ra lỗi khi đóng kết nối',
                life: 3000
            });
        }

        setConnectionStatus(false);
        setConnectMessage(null);
    };

    const getStatusDisplay = (status: string) => {
        switch (status) {
            case DeviceStatus.ACTIVE:
                return <span style={{ color: 'green', fontWeight: 'bold' }}>{DeviceStatus.ACTIVE}</span>;
            case DeviceStatus.INACTIVE:
                return <span style={{ color: 'orange', fontWeight: 'bold' }}>{DeviceStatus.INACTIVE}</span>;
            case DeviceStatus.NOT_CHECKED:
                return <span style={{ color: 'blue', fontWeight: 'bold' }}>{DeviceStatus.NOT_CHECKED}</span>;
            case DeviceStatus.CHECKING:
                return <span style={{ color: 'purple', fontWeight: 'bold' }}>{DeviceStatus.CHECKING}</span>;
            default:
                return <span style={{ color: 'red', fontWeight: 'bold' }}>Không xác định</span>;
        }
    };

    const renderConnectionDetails = () => {
        if (!deviceData?.technical_link) {
            return <p>Không có dữ liệu cấu hình.</p>;
        }

        const { serial, tcp_client, tcp_server } = deviceData.technical_link;

        const renderStatus = () => (
            <li>
                <strong>Trạng thái:</strong> {getStatusDisplay(deviceData.status)}
            </li>
        );

        switch (deviceData.device_protocol) {
            case 'serial':
                return serial ? (
                    <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <li>
                            <strong>Cổng:</strong> {serial.port}
                        </li>
                        <li>
                            <strong>Baud rate:</strong> {serial.baud_rate}
                        </li>
                        <li>
                            <strong>Parity:</strong> {serial.parity}
                        </li>
                        <li>
                            <strong>Data bits:</strong> {serial.data_bits}
                        </li>
                        <li>
                            <strong>Stop bits:</strong> {serial.stop_bits}
                        </li>
                        {renderStatus()}
                    </ul>
                ) : (
                    <p>Thiếu cấu hình cổng Serial</p>
                );

            case 'tcp_client':
                return tcp_client ? (
                    <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <li>
                            <strong>IP:</strong> {tcp_client.ip_address}
                        </li>
                        <li>
                            <strong>Port:</strong> {tcp_client.port}
                        </li>
                        {renderStatus()}
                    </ul>
                ) : (
                    <p>Thiếu cấu hình TCP Client</p>
                );

            case 'tcp_server':
                return tcp_server ? (
                    <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <li>
                            <strong>IP:</strong> {tcp_server.ip_address}
                        </li>
                        <li>
                            <strong>Port:</strong> {tcp_server.port}
                        </li>
                        {renderStatus()}
                    </ul>
                ) : (
                    <p>Thiếu cấu hình TCP Server</p>
                );

            default:
                return <p>Loại giao thức không được hỗ trợ.</p>;
        }
    };

    if (loading) {
        return <p>Đang tải dữ liệu...</p>;
    }

    if (error) {
        return <p style={{ color: 'red' }}>{error}</p>;
    }

    if (!deviceData) {
        return <p>Không tìm thấy dữ liệu thiết bị.</p>;
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '20px' }}>
            <Toast ref={toast} />
            <div style={{ display: 'flex', gap: '20px' }}>
                <div style={{ flex: 1, border: '1px solid #ddd', padding: '15px', borderRadius: '8px' }}>
                    <h3 style={{ backgroundColor: '#e6f7ff', padding: '10px' }}>Thông tin thiết bị xét nghiệm</h3>
                    <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <li>
                            <strong>Mã thiết bị:</strong> {deviceData.device_code}
                        </li>
                        <li>
                            <strong>Tên thiết bị:</strong> {deviceData.device_name}
                        </li>
                        <li>
                            <strong>Hãng SX:</strong> {deviceData.supplier || 'Không có dữ liệu'}
                        </li>
                        <li>
                            <strong>Mẫu xét nghiệm:</strong> {deviceData.sample_type_id || 'Không có dữ liệu'}
                        </li>
                        <li>
                            <strong>Loại kết nối:</strong> {deviceData.device_protocol}
                        </li>
                        <li>
                            <strong>Trạng thái:</strong> {getStatusDisplay(deviceData.status)}
                        </li>
                        <li>
                            <strong>Trạm xét nghiệm:</strong> {deviceData.workstation.name || 'Không có dữ liệu'}
                        </li>
                    </ul>
                </div>

                <div style={{ flex: 1, border: '1px solid #ddd', padding: '15px', borderRadius: '8px' }}>
                    <h3 style={{ backgroundColor: '#e6f7ff', padding: '10px' }}>Cấu hình thông số kết nối</h3>
                    {renderConnectionDetails()}
                </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '20px', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <Button onClick={handleConnect} disabled={connectionStatus === true}>
                        Kiểm tra kết nối
                    </Button>
                    <Button onClick={handleClose} severity="danger">
                        Đóng kết nối
                    </Button>
                </div>
            </div>
            {connectMessage && (
                <div ref={resultRef} style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', border: '1px solid #ddd', padding: '10px' }}>
                    <h3 style={{ width: '95%', backgroundColor: '#e6f7ff', padding: '10px' }}>Kết quả kiểm tra kết nối</h3>
                    <textarea
                        readOnly
                        value={connectMessage}
                        placeholder="Kết quả kiểm tra kết nối sẽ hiển thị ở đây"
                        style={{
                            width: '95%',
                            height: '50px',
                            borderRadius: '8px',
                            padding: '10px',
                            border: '1px solid #ddd',
                            borderColor: connectionStatus === false ? 'red' : 'green',
                            resize: 'none',
                            color: connectionStatus === false ? 'red' : 'green'
                        }}
                    />
                </div>
            )}
        </div>
    );
}
