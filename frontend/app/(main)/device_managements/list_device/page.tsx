'use client';
import { FilterMatchMode, FilterOperator } from 'primereact/api';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { Dialog } from 'primereact/dialog';
import { InputNumber } from 'primereact/inputnumber';
import { Toast } from 'primereact/toast';
import React, { useEffect, useState, useRef } from 'react';
import { Timeline } from 'primereact/timeline';
import { Card } from 'primereact/card';
import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface Camera {
    camera_id: string;
    camera_code: string;
    ip_address: string;
    port: number;
    connection_string: string;
    location_id: string;
    resolution: string;
    fps: number;
    status: string;
    created_at: string;
    updated_at: string;
}

interface CameraFormData {
    camera_code: string;
    ip_address: string;
    port: number;
    connection_string: string;
    location_id: string;
    resolution: string;
    fps: number;
    status?: string;
}

interface AlertEvent {
    time: string;
    type: string;
    description: string;
    severity: 'info' | 'success' | 'warn' | 'error';
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    pages: number;
    data: Camera[];
    success: boolean;
}

const CameraManagement = () => {
    const [cameras, setCameras] = useState<Camera[]>([]);
    const [filters, setFilters] = useState<DataTableFilterMeta>({});
    const [loading, setLoading] = useState(true);
    const [globalFilterValue, setGlobalFilterValue] = useState('');
    const [displayAddDialog, setDisplayAddDialog] = useState(false);
    const [displayEditDialog, setDisplayEditDialog] = useState(false);
    const [displayLiveView, setDisplayLiveView] = useState(false);
    const [selectedCamera, setSelectedCamera] = useState<Camera | null>(null);
    const [editingCamera, setEditingCamera] = useState<Camera | null>(null);
    const [formData, setFormData] = useState<CameraFormData>({
        camera_code: '',
        ip_address: '',
        port: 554,
        connection_string: '',
        location_id: '',
        resolution: '1080p',
        fps: 30,
        status: 'active'
    });
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [alerts, setAlerts] = useState<AlertEvent[]>([]);
    const toast = useRef<Toast>(null);

    const [urlChecked, setUrlChecked] = useState(false); // Đã kiểm tra thành công chưa
    const [urlChecking, setUrlChecking] = useState(false); // Đang kiểm tra
    const [urlValid, setUrlValid] = useState<null | boolean>(null); // null: chưa kiểm tra,

    const resolutionOptions = [
        { label: '1080p (Full HD)', value: '1080p' },
        { label: '1440p (2K)', value: '1440p' },
        { label: '2160p (4K)', value: '2160p' },
        { label: '720p (HD)', value: '720p' },
        { label: '480p (SD)', value: '480p' }
    ];

    const statusOptions = [
        { label: 'Hoạt động', value: 'Active' },
        { label: 'Không hoạt động', value: 'InActive' },
        { label: 'Đang bảo trì', value: 'Maintenance' }
    ];

    const generateFakeAlerts = (): AlertEvent[] => {
        const now = new Date();
        const alertTypes = [
            { type: 'Phát hiện chuyển động', severity: 'info' },
            { type: 'Phát hiện khuôn mặt', severity: 'success' },
            { type: 'Đối tượng lạ', severity: 'warn' },
            { type: 'Xâm nhập khu vực hạn chế', severity: 'error' }
        ];

        const descriptions = ['Phát hiện chuyển động tại khu vực cổng chính', 'Nhận diện được khuôn mặt: Nguyễn Văn A', 'Phát hiện đối tượng khả nghi tại khu vực bảo vệ', 'Phát hiện người không có thẩm quyền vào khu vực cấm'];

        return Array.from({ length: 5 }, (_, index) => {
            const randomTime = new Date(now.getTime() - Math.floor(Math.random() * 3600000));
            const randomAlertType = alertTypes[Math.floor(Math.random() * alertTypes.length)];
            const randomDescription = descriptions[Math.floor(Math.random() * descriptions.length)];
            return {
                time: randomTime.toLocaleTimeString('vi-VN'),
                type: randomAlertType.type,
                description: randomDescription,
                severity: randomAlertType.severity as 'info' | 'success' | 'warn' | 'error'
            };
        });
    };

    useEffect(() => {
        // Gọi API thực tế
        fetchCameras();
        initFilters();
    }, []);

    const fetchCameras = async () => {
        try {
            setLoading(true);
            const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras`);
            if (!response.ok) {
                throw new Error(`Lỗi: ${response.status}`);
            }
            const data: ApiResponse = await response.json();

            if (data.success && data.data) {
                setCameras(data.data);
            } else {
                throw new Error('Dữ liệu không hợp lệ');
            }
        } catch (error) {
            console.error('Lỗi khi lấy dữ liệu camera:', error);
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Không thể tải danh sách camera',
                life: 3000
            });
        } finally {
            setLoading(false);
        }
    };

    const initFilters = () => {
        setFilters({
            global: { value: null, matchMode: FilterMatchMode.CONTAINS },
            camera_code: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.STARTS_WITH }]
            },
            location_id: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.STARTS_WITH }]
            },
            ip_address: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.STARTS_WITH }]
            },
            resolution: { value: null, matchMode: FilterMatchMode.EQUALS },
            status: { value: null, matchMode: FilterMatchMode.EQUALS }
        });
        setGlobalFilterValue('');
    };

    const clearFilter = () => {
        initFilters();
    };

    const onGlobalFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        let _filters = { ...filters };
        (_filters['global'] as any).value = value;

        setFilters(_filters);
        setGlobalFilterValue(value);
    };

    const showAddCameraDialog = () => {
        // Reset form data
        setFormData({
            camera_code: '',
            ip_address: '',
            port: 554,
            connection_string: '',
            location_id: '',
            resolution: '1080p',
            fps: 30,
            status: 'active'
        });
        setFormErrors({});
        setDisplayAddDialog(true);
    };

    const hideAddCameraDialog = () => {
        setDisplayAddDialog(false);
    };

    const showEditCameraDialog = (camera: Camera) => {
        setEditingCamera(camera);
        setFormData({
            camera_code: camera.camera_code,
            ip_address: camera.ip_address,
            port: camera.port,
            connection_string: camera.connection_string,
            location_id: camera.location_id,
            resolution: camera.resolution,
            fps: camera.fps,
            status: camera.status
        });
        setFormErrors({});
        setDisplayEditDialog(true);
    };

    const hideEditCameraDialog = () => {
        setDisplayEditDialog(false);
        setEditingCamera(null);
    };

    const showLiveView = (camera: Camera) => {
        setSelectedCamera(camera);
        setAlerts(generateFakeAlerts());
        setDisplayLiveView(true);
    };

    const hideLiveView = () => {
        setDisplayLiveView(false);
        setSelectedCamera(null);
    };

    const handleInputChange = <K extends keyof CameraFormData>(key: K, value: CameraFormData[K]) => {
        setFormData({ ...formData, [key]: value });
        if (formErrors[key]) {
            const updatedErrors = { ...formErrors };
            delete updatedErrors[key];
            setFormErrors(updatedErrors);
        }
        // Nếu thay đổi trường connection_string thì reset trạng thái kiểm tra
        if (key === 'connection_string') {
            setUrlChecked(false);
            setUrlValid(null);
        }
    };

    const handleCheckUrl = async () => {
        setUrlChecking(true);
        setUrlChecked(false);
        setUrlValid(null);
        try {
            const isValid = await checkCameraUrl(formData.connection_string);
            setUrlValid(isValid);
            setUrlChecked(isValid);
            if (!isValid) {
                toast.current?.show({
                    severity: 'warn',
                    summary: 'URL không hợp lệ',
                    detail: 'Không thể kết nối tới camera với URL này.',
                    life: 2500
                });
            }
        } catch {
            setUrlValid(false);
            setUrlChecked(false);
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi kiểm tra URL',
                detail: 'Không thể kiểm tra kết nối. Vui lòng thử lại.',
                life: 2500
            });
        }
        setUrlChecking(false);
    };

    const validateForm = () => {
        const errors: Record<string, string> = {};

        if (!formData.camera_code) errors.camera_code = 'Mã camera là bắt buộc';

        if (!formData.ip_address) {
            errors.ip_address = 'Địa chỉ IP là bắt buộc';
        } else if (!/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(formData.ip_address)) {
            errors.ip_address = 'Địa chỉ IP không hợp lệ';
        }

        if (!formData.port || formData.port < 1 || formData.port > 65535) {
            errors.port = 'Port phải nằm trong khoảng từ 1 đến 65535';
        }

        if (!formData.connection_string) errors.connection_string = 'URL kết nối là bắt buộc';
        if (!formData.location_id) errors.location_id = 'Địa điểm là bắt buộc';
        if (!formData.resolution) errors.resolution = 'Độ phân giải là bắt buộc';

        if (!formData.fps || formData.fps < 1 || formData.fps > 120) {
            errors.fps = 'FPS phải nằm trong khoảng từ 1 đến 120';
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const addCamera = async () => {
        if (validateForm()) {
            try {
                // Tạo đối tượng camera mới để gửi đến API
                const cameraDataToSend = {
                    camera_code: formData.camera_code,
                    ip_address: formData.ip_address,
                    port: formData.port,
                    connection_string: formData.connection_string,
                    location_id: formData.location_id,
                    resolution: formData.resolution,
                    fps: formData.fps,
                    status: 'active'
                };

                // Gọi API để thêm camera
                const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(cameraDataToSend)
                });

                if (!response.ok) {
                    throw new Error(`Lỗi: ${response.status}`);
                }

                // Nhận dữ liệu phản hồi từ API
                const responseData = await response.json();

                // Cập nhật danh sách camera trong UI bằng cách gọi lại API
                fetchCameras();

                // Hiển thị thông báo thành công
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: 'Đã thêm camera mới',
                    life: 3000
                });

                // Đóng dialog
                hideAddCameraDialog();
            } catch (error) {
                console.error('Lỗi khi thêm camera:', error);
                toast.current?.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: 'Có lỗi xảy ra khi thêm camera',
                    life: 3000
                });
            }
        }
    };

    const checkCameraUrl = async (url: string): Promise<boolean> => {
        const response = await axios.get(`http://localhost:5000/check_camera?camera_url=${encodeURIComponent(url)}`);
        return response.data.status === true;
    };

    const updateCamera = async () => {
        if (validateForm() && editingCamera) {
            try {
                // Tạo đối tượng camera cập nhật để gửi đến API
                const cameraDataToSend = {
                    camera_code: formData.camera_code,
                    ip_address: formData.ip_address,
                    port: formData.port,
                    connection_string: formData.connection_string,
                    location_id: formData.location_id,
                    resolution: formData.resolution,
                    fps: formData.fps,
                    status: formData.status
                };

                // Gọi API để cập nhật camera
                const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/${editingCamera.camera_id}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(cameraDataToSend)
                });

                if (!response.ok) {
                    throw new Error(`Lỗi: ${response.status}`);
                }

                // Nhận dữ liệu phản hồi từ API
                const responseData = await response.json();

                // Cập nhật danh sách camera trong UI bằng cách gọi lại API
                fetchCameras();

                // Hiển thị thông báo thành công
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: 'Đã cập nhật camera',
                    life: 3000
                });

                // Đóng dialog
                hideEditCameraDialog();
            } catch (error) {
                console.error('Lỗi khi cập nhật camera:', error);
                toast.current?.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: 'Có lỗi xảy ra khi cập nhật camera',
                    life: 3000
                });
            }
        }
    };

    const deleteCamera = async (cameraId: string) => {
        try {
            // Gọi API để xóa camera
            const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/${cameraId}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`Lỗi: ${response.status}`);
            }

            // Cập nhật danh sách camera trong UI bằng cách gọi lại API
            fetchCameras();

            // Hiển thị thông báo thành công
            toast.current?.show({
                severity: 'success',
                summary: 'Thành công',
                detail: 'Đã xóa camera',
                life: 3000
            });
        } catch (error) {
            console.error('Lỗi khi xóa camera:', error);
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Có lỗi xảy ra khi xóa camera',
                life: 3000
            });
        }
    };

    const confirmDeleteCamera = (camera: Camera) => {
        if (window.confirm(`Bạn có chắc chắn muốn xóa camera "${camera.camera_code}" không?`)) {
            deleteCamera(camera.camera_id);
        }
    };

    const renderHeader = () => {
        return (
            <div className="flex justify-content-between">
                <Button type="button" icon="pi pi-filter-slash" label="Xóa lọc" outlined onClick={clearFilter} />
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={globalFilterValue} onChange={onGlobalFilterChange} placeholder="Tìm kiếm..." />
                </span>
            </div>
        );
    };

    const formatDate = (value: string) => {
        return new Date(value).toLocaleString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const dateBodyTemplate = (rowData: Camera, field: keyof Camera) => {
        return rowData[field] ? formatDate(rowData[field] as string) : '';
    };

    const resolutionFilterTemplate = (options: any) => {
        return <Dropdown value={options.value} options={resolutionOptions.map((opt) => opt.value)} onChange={(e) => options.filterCallback(e.value)} placeholder="Chọn độ phân giải" className="p-column-filter" showClear />;
    };

    const statusBodyTemplate = (rowData: Camera) => {
        const statusConfig: { [key: string]: { label: string; className: string } } = {
            Active: { label: 'Hoạt động', className: 'bg-green-100 text-green-700' },
            Offline: { label: 'Không hoạt động', className: 'bg-red-100 text-gray-700' },
            Maintenance: { label: 'Đang bảo trì', className: 'bg-yellow-100 text-yellow-700' },
            Error: { label: 'Lỗi', className: 'bg-yellow-100 text-red-700' }
        };

        if (!rowData.status) return <span>-</span>;

        const status = statusConfig[rowData.status as keyof typeof statusConfig] || { label: rowData.status, className: 'bg-gray-100 text-gray-700' };
        return <span className={`px-2 py-1 rounded-md ${status.className}`}>{status.label}</span>;
    };

    const statusFilterTemplate = (options: any) => {
        return <Dropdown value={options.value} options={statusOptions} onChange={(e) => options.filterCallback(e.value)} optionLabel="label" optionValue="value" placeholder="Chọn trạng thái" className="p-column-filter" showClear />;
    };

    const actionBodyTemplate = (rowData: Camera) => {
        return (
            <div className="flex gap-2 justify-content-center">
                {/* <Button icon="pi pi-video" rounded severity="info" tooltip="Xem trực tiếp" tooltipOptions={{ position: 'top' }} onClick={() => showLiveView(rowData)} disabled={rowData.status !== 'active'} /> */}
                <Button icon="pi pi-pencil" rounded severity="success" tooltip="Chỉnh sửa" tooltipOptions={{ position: 'top' }} onClick={() => showEditCameraDialog(rowData)} />
                <Button icon="pi pi-trash" rounded severity="danger" tooltip="Xóa" tooltipOptions={{ position: 'top' }} onClick={() => confirmDeleteCamera(rowData)} />
            </div>
        );
    };

    const header = renderHeader();

    const addDialogFooter = (
        <React.Fragment>
            <Button label="Hủy" icon="pi pi-times" outlined onClick={hideAddCameraDialog} />
            <Button label="Lưu" icon="pi pi-check" onClick={addCamera} disabled={!urlChecked || urlValid !== true} />
        </React.Fragment>
    );

    const editDialogFooter = (
        <React.Fragment>
            <Button label="Hủy" icon="pi pi-times" outlined onClick={hideEditCameraDialog} />
            <Button label="Cập nhật" icon="pi pi-check" onClick={updateCamera} />
        </React.Fragment>
    );

    const liveViewFooter = (
        <div className="flex justify-content-end">
            <Button label="Đóng" icon="pi pi-times" onClick={hideLiveView} />
        </div>
    );

    // Component hiển thị mục trong timeline
    const customizedMarker = (item: AlertEvent) => {
        return (
            <span className={`flex w-2rem h-2rem align-items-center justify-content-center text-white border-circle z-1 shadow-1 bg-${item.severity}-500`}>
                <i className={`pi ${item.severity === 'info' ? 'pi-info-circle' : item.severity === 'success' ? 'pi-check-circle' : item.severity === 'warn' ? 'pi-exclamation-triangle' : 'pi-times-circle'}`}></i>
            </span>
        );
    };

    const customizedContent = (item: AlertEvent) => {
        return (
            <Card className={`mb-3 border-${item.severity}-500`} style={{ borderLeft: '6px solid' }}>
                <div className="flex flex-column">
                    <small className="text-color-secondary mb-1">{item.time}</small>
                    <div className="flex align-items-center">
                        <span className={`inline-flex py-1 px-2 border-round mr-2 text-${item.severity}-500 bg-${item.severity}-100 font-medium`}>{item.type}</span>
                    </div>
                    <p className="line-height-3 my-2">{item.description}</p>
                </div>
            </Card>
        );
    };

    return (
        <div className="layout-main">
            <div className="card">
                <Toast ref={toast} />

                <div className="flex justify-content-between align-items-center mb-4">
                    <h5 className="m-0">Quản Lý Camera</h5>
                    <Button label="Thêm Camera" icon="pi pi-plus" className="p-button-success" onClick={showAddCameraDialog} />
                </div>

                <DataTable
                    value={cameras}
                    paginator
                    rows={10}
                    dataKey="camera_id"
                    filters={filters}
                    filterDisplay="menu"
                    loading={loading}
                    globalFilterFields={['camera_code', 'location_id', 'ip_address']}
                    header={header}
                    emptyMessage="Không tìm thấy camera nào"
                    className="p-datatable-gridlines"
                >
                    <Column field="camera_code" header="Mã Camera" filter filterPlaceholder="Tìm theo mã" style={{ minWidth: '120px' }} />
                    <Column field="ip_address" header="Địa chỉ IP" filter filterPlaceholder="Tìm theo IP" style={{ minWidth: '150px' }} />
                    <Column field="port" header="Port" style={{ minWidth: '80px' }} />
                    <Column field="connection_string" header="URL kết nối" style={{ minWidth: '200px' }} />
                    <Column field="location_id" header="Địa điểm" filter filterPlaceholder="Tìm theo địa điểm" style={{ minWidth: '200px' }} />
                    <Column field="resolution" header="Độ phân giải" filter filterElement={resolutionFilterTemplate} showFilterMatchModes={false} style={{ minWidth: '120px' }} />
                    <Column field="fps" header="FPS" style={{ minWidth: '80px' }} />
                    <Column field="status" header="Trạng thái" body={statusBodyTemplate} filter filterElement={statusFilterTemplate} showFilterMatchModes={false} style={{ minWidth: '150px' }} />
                    <Column field="created_at" header="Thời gian tạo" body={(rowData) => dateBodyTemplate(rowData, 'created_at')} style={{ minWidth: '180px' }} />
                    <Column field="updated_at" header="Thời gian cập nhật" body={(rowData) => dateBodyTemplate(rowData, 'updated_at')} style={{ minWidth: '180px' }} />
                    <Column body={actionBodyTemplate} exportable={false} style={{ minWidth: '150px', textAlign: 'center' }} />
                </DataTable>

                {/* Dialog thêm camera */}
                <Dialog visible={displayAddDialog} style={{ width: '650px' }} header="Thêm Camera Mới" modal className="p-fluid" footer={addDialogFooter} onHide={hideAddCameraDialog}>
                    <div className="formgrid grid mt-3">
                        <div className="field col-12">
                            <label htmlFor="camera_code">Mã camera:</label>
                            <InputText placeholder="Nhập mã camera" id="camera_code" value={formData.camera_code} onChange={(e) => handleInputChange('camera_code', e.target.value)} className={formErrors.camera_code ? 'p-invalid' : ''} />
                            {formErrors.camera_code && <small className="p-error">{formErrors.camera_code}</small>}
                        </div>
                        <div className="field col-12 md:col-8">
                            <label htmlFor="ip_address">Địa chỉ IP:</label>
                            <InputText placeholder="Ví dụ: 192.168.1.100" id="ip_address" value={formData.ip_address} onChange={(e) => handleInputChange('ip_address', e.target.value)} className={formErrors.ip_address ? 'p-invalid' : ''} />
                            {formErrors.ip_address && <small className="p-error">{formErrors.ip_address}</small>}
                        </div>
                        <div className="field col-12 md:col-4">
                            <label htmlFor="port">Port:</label>
                            <InputNumber id="port" value={formData.port} onValueChange={(e) => handleInputChange('port', e.value || 0)} min={1} max={65535} className={formErrors.port ? 'p-invalid' : ''} />
                            {formErrors.port && <small className="p-error">{formErrors.port}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="connection_string">URL kết nối:</label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <InputText
                                    placeholder="Ví dụ: rtsp://192.168.1.100:554"
                                    id="connection_string"
                                    value={formData.connection_string}
                                    onChange={(e) => handleInputChange('connection_string', e.target.value)}
                                    className={formErrors.connection_string ? 'p-invalid' : ''}
                                    style={{ flex: 1 }}
                                />
                                {/* <Button
                                     style={{ minWidth: '40px', maxWidth: '100px' }}
                                    size="small"
                                    label={urlChecking ? "Đang kiểm tra..." : "Check"}
                                    icon={urlValid === true ? "pi pi-check" : urlValid === false ? "pi pi-times" : "pi pi-search"}
                                    onClick={handleCheckUrl}
                                    loading={urlChecking}
                                    severity={urlValid === true ? "success" : urlValid === false ? "danger" : undefined}
                                    disabled={urlChecking || !formData.connection_string}
                                /> */}
                            </div>
                            {formErrors.connection_string && <small className="p-error">{formErrors.connection_string}</small>}
                            {urlValid === false && <small className="p-error">URL không hợp lệ hoặc không kết nối được!</small>}
                            {urlValid === true && <small className="p-success">URL hợp lệ!</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="location_id">Địa điểm:</label>
                            <InputText placeholder="Nhập vị trí lắp đặt camera" id="location_id" value={formData.location_id} onChange={(e) => handleInputChange('location_id', e.target.value)} className={formErrors.location_id ? 'p-invalid' : ''} />
                            {formErrors.location_id && <small className="p-error">{formErrors.location_id}</small>}
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="resolution">Độ phân giải:</label>
                            <Dropdown
                                id="resolution"
                                value={formData.resolution}
                                options={resolutionOptions}
                                onChange={(e) => {
                                    handleInputChange('resolution', e.value);
                                }}
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Chọn độ phân giải"
                                className={formErrors.resolution ? 'p-invalid' : ''}
                            />
                            {formErrors.resolution && <small className="p-error">{formErrors.resolution}</small>}
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="fps">FPS (Khung hình/giây):</label>
                            <InputNumber id="fps" value={formData.fps} onValueChange={(e) => handleInputChange('fps', e.value || 0)} min={1} max={120} showButtons className={formErrors.fps ? 'p-invalid' : ''} />
                            {formErrors.fps && <small className="p-error">{formErrors.fps}</small>}
                        </div>
                    </div>
                </Dialog>

                {/* Dialog chỉnh sửa camera */}
                <Dialog visible={displayEditDialog} style={{ width: '650px' }} header="Chỉnh Sửa Camera" modal className="p-fluid" footer={editDialogFooter} onHide={hideEditCameraDialog}>
                    <div className="formgrid grid mt-3">
                        <div className="field col-12">
                            <label htmlFor="edit_camera_code">Mã camera:</label>
                            <InputText placeholder="Nhập mã camera" id="edit_camera_code" value={formData.camera_code} onChange={(e) => handleInputChange('camera_code', e.target.value)} className={formErrors.camera_code ? 'p-invalid' : ''} />
                            {formErrors.camera_code && <small className="p-error">{formErrors.camera_code}</small>}
                        </div>
                        <div className="field col-12 md:col-8">
                            <label htmlFor="edit_ip_address">Địa chỉ IP:</label>
                            <InputText placeholder="Ví dụ: 192.168.1.100" id="edit_ip_address" value={formData.ip_address} onChange={(e) => handleInputChange('ip_address', e.target.value)} className={formErrors.ip_address ? 'p-invalid' : ''} />
                            {formErrors.ip_address && <small className="p-error">{formErrors.ip_address}</small>}
                        </div>
                        <div className="field col-12 md:col-4">
                            <label htmlFor="edit_port">Port:</label>
                            <InputNumber id="edit_port" value={formData.port} onValueChange={(e) => handleInputChange('port', e.value || 0)} min={1} max={65535} className={formErrors.port ? 'p-invalid' : ''} />
                            {formErrors.port && <small className="p-error">{formErrors.port}</small>}
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="edit_status">Trạng thái:</label>
                            <Dropdown
                                id="edit_status"
                                value={formData.status}
                                options={statusOptions}
                                onChange={(e) => {
                                    handleInputChange('status', e.value);
                                }}
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Chọn trạng thái"
                                className={formErrors.status ? 'p-invalid' : ''}
                            />
                            {formErrors.status && <small className="p-error">{formErrors.status}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="edit_connection_url">URL kết nối:</label>
                            <InputText
                                placeholder="Ví dụ: rtsp://192.168.1.100:554"
                                id="edit_connection_url"
                                value={formData.connection_string}
                                onChange={(e) => handleInputChange('connection_string', e.target.value)}
                                className={formErrors.connection_string ? 'p-invalid' : ''}
                            />
                            {formErrors.connection_string && <small className="p-error">{formErrors.connection_string}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="edit_location">Địa điểm:</label>
                            <InputText
                                placeholder="Nhập vị trí lắp đặt camera"
                                id="edit_location"
                                value={formData.location_id}
                                onChange={(e) => handleInputChange('location_id', e.target.value)}
                                className={formErrors.location_id ? 'p-invalid' : ''}
                            />
                            {formErrors.location_id && <small className="p-error">{formErrors.location_id}</small>}
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="edit_resolution">Độ phân giải:</label>
                            <Dropdown
                                id="edit_resolution"
                                value={formData.resolution}
                                options={resolutionOptions}
                                onChange={(e) => {
                                    handleInputChange('resolution', e.value);
                                }}
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Chọn độ phân giải"
                                className={formErrors.resolution ? 'p-invalid' : ''}
                            />
                            {formErrors.resolution && <small className="p-error">{formErrors.resolution}</small>}
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="edit_fps">FPS (Khung hình/giây):</label>
                            <InputNumber id="edit_fps" value={formData.fps} onValueChange={(e) => handleInputChange('fps', e.value || 0)} min={1} max={120} showButtons className={formErrors.fps ? 'p-invalid' : ''} />
                            {formErrors.fps && <small className="p-error">{formErrors.fps}</small>}
                        </div>
                    </div>
                </Dialog>

                {/* Dialog xem camera trực tiếp */}
                <Dialog
                    visible={displayLiveView}
                    style={{ width: '90%', maxWidth: '1200px' }}
                    header={selectedCamera ? `Xem trực tiếp: ${selectedCamera.location_id} (${selectedCamera.camera_code})` : 'Xem trực tiếp'}
                    modal
                    footer={liveViewFooter}
                    onHide={hideLiveView}
                    maximizable
                >
                    {selectedCamera && (
                        <div className="grid">
                            <div className="col-12 md:col-8">
                                <div className="card p-0 overflow-hidden">
                                    <div className="relative">
                                        {/* Khung giả lập camera */}
                                        <div className="bg-black flex align-items-center justify-content-center" style={{ height: '500px', position: 'relative' }}>
                                            {/* Hiển thị hình ảnh giả lập */}
                                            <div className="absolute top-0 left-0 p-3 flex gap-2">
                                                <span className="bg-gray-900 text-white px-2 py-1 border-round text-sm">{selectedCamera.camera_code}</span>
                                                <span className="bg-gray-900 text-white px-2 py-1 border-round text-sm">{selectedCamera.resolution}</span>
                                                <span className="bg-gray-900 text-white px-2 py-1 border-round text-sm">{selectedCamera.fps} FPS</span>
                                            </div>

                                            {/* Thời gian thực */}
                                            <div className="absolute top-0 right-0 p-3">
                                                <span className="bg-gray-900 text-white px-2 py-1 border-round text-sm">{new Date().toLocaleTimeString('vi-VN')}</span>
                                            </div>

                                            {/* Nội dung chính của camera */}
                                            <div className="text-center">
                                                <i className="pi pi-video text-white text-5xl mb-3"></i>
                                                <h3 className="text-white">Camera đang phát trực tiếp</h3>
                                                <p className="text-gray-400">Đang xem: {selectedCamera.location_id}</p>
                                                <p className="text-gray-400">Mã camera: {selectedCamera.camera_code}</p>
                                                <p className="text-gray-400">URL kết nối: {selectedCamera.connection_string}</p>
                                            </div>

                                            {/* Thông tin camera ở dưới */}
                                            <div className="absolute bottom-0 left-0 right-0 p-3 bg-black-alpha-50 flex justify-content-between">
                                                <span className="text-white">
                                                    IP: {selectedCamera.ip_address}:{selectedCamera.port}
                                                </span>
                                                <span className="text-white">Cập nhật: {selectedCamera.updated_at ? formatDate(selectedCamera.updated_at) : 'N/A'}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="col-12 md:col-4">
                                <h5>Cảnh báo gần đây</h5>
                                <Timeline value={alerts} marker={customizedMarker} content={customizedContent} />
                            </div>
                        </div>
                    )}
                </Dialog>
            </div>
        </div>
    );
};

export default CameraManagement;
