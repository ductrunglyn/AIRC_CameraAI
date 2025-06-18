import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import React, { useState, forwardRef, useImperativeHandle } from 'react';
import { z } from 'zod';

const formSchema = z.object({
    camera_id: z.string().min(1, 'Mã camera là bắt buộc'),
    ip_address: z
        .string()
        .min(1, 'Địa chỉ IP là bắt buộc')
        .regex(/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/, 'Địa chỉ IP không hợp lệ'),
    location: z.string().min(1, 'Địa điểm là bắt buộc'),
    resolution: z.string().min(1, 'Độ phân giải là bắt buộc'),
    fps: z.number().min(1, 'FPS phải lớn hơn 0').max(120, 'FPS không được vượt quá 120'),
    status: z.enum(['active', 'inactive', 'maintenance'], {
        errorMap: () => ({ message: 'Trạng thái là bắt buộc' })
    }),
    status_name: z.string()
});

type CameraFormData = z.infer<typeof formSchema>;

const CameraForm = forwardRef<{
    validateForm: () => boolean;
    formData: CameraFormData;
    setInitialData: (data: CameraFormData) => void;
}>((_, ref) => {
    const [formData, setFormData] = useState<CameraFormData>({
        camera_id: '',
        ip_address: '',
        location: '',
        resolution: '',
        fps: 30,
        status: 'active',
        status_name: 'Hoạt động'
    });

    const [errors, setErrors] = useState<Record<string, string>>({});

    const resolutionOptions = [
        { label: '1920x1080 (Full HD)', value: '1920x1080' },
        { label: '2560x1440 (2K)', value: '2560x1440' },
        { label: '3840x2160 (4K)', value: '3840x2160' },
        { label: '1280x720 (HD)', value: '1280x720' },
        { label: '640x480 (SD)', value: '640x480' }
    ];

    const statusOptions = [
        { label: 'Hoạt động', value: 'active' },
        { label: 'Không hoạt động', value: 'inactive' },
        { label: 'Đang bảo trì', value: 'maintenance' }
    ];

    const handleInputChange = <K extends keyof CameraFormData>(key: K, value: CameraFormData[K]) => {
        setFormData({ ...formData, [key]: value });
        if (errors[key]) {
            const updatedErrors = { ...errors };
            delete updatedErrors[key];
            setErrors(updatedErrors);
        }
    };

    const handleBlur = <K extends keyof CameraFormData>(key: K) => {
        if (!formData[key] && key !== 'fps') {
            let fieldLabel = '';
            switch (key) {
                case 'camera_id':
                    fieldLabel = 'Mã camera';
                    break;
                case 'ip_address':
                    fieldLabel = 'Địa chỉ IP';
                    break;
                case 'location':
                    fieldLabel = 'Địa điểm';
                    break;
                case 'resolution':
                    fieldLabel = 'Độ phân giải';
                    break;
                case 'status':
                    fieldLabel = 'Trạng thái';
                    break;
                default:
                    fieldLabel = 'Trường dữ liệu';
            }
            setErrors({ ...errors, [key]: `${fieldLabel} không được để trống` });
        }
    };

    const validateForm = () => {
        const result = formSchema.safeParse(formData);
        if (!result.success) {
            const validationErrors = result.error.errors.reduce((acc, error) => {
                acc[error.path[0]] = error.message;
                return acc;
            }, {} as Record<string, string>);
            setErrors(validationErrors);
            return false;
        }

        setErrors({});
        return true;
    };

    useImperativeHandle(ref, () => ({
        validateForm,
        formData,
        setInitialData: (data: CameraFormData) => {
            setFormData(data);
            setErrors({});
        }
    }));

    return (
        <div className="p-fluid" style={{ position: 'relative', minHeight: '40vh' }}>
            <div className="formgrid grid">
                <div className="p-3">
                    <h3 style={{ marginBottom: '15px' }}>Thông tin camera</h3>
                    <div className="formgrid grid">
                        <div className="field col-12 md:col-6">
                            <label htmlFor="camera_id">Mã camera:</label>
                            <InputText
                                placeholder="Nhập mã camera"
                                id="camera_id"
                                value={formData.camera_id}
                                onChange={(e) => handleInputChange('camera_id', e.target.value)}
                                onBlur={() => handleBlur('camera_id')}
                                className={errors.camera_id ? 'p-invalid' : ''}
                            />
                            {errors.camera_id && <small className="p-error">{errors.camera_id}</small>}
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="ip_address">Địa chỉ IP:</label>
                            <InputText
                                placeholder="Ví dụ: 192.168.1.100"
                                id="ip_address"
                                value={formData.ip_address}
                                onChange={(e) => handleInputChange('ip_address', e.target.value)}
                                onBlur={() => handleBlur('ip_address')}
                                className={errors.ip_address ? 'p-invalid' : ''}
                            />
                            {errors.ip_address && <small className="p-error">{errors.ip_address}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="location">Địa điểm:</label>
                            <InputText
                                placeholder="Nhập vị trí lắp đặt camera"
                                id="location"
                                value={formData.location}
                                onChange={(e) => handleInputChange('location', e.target.value)}
                                onBlur={() => handleBlur('location')}
                                className={errors.location ? 'p-invalid' : ''}
                            />
                            {errors.location && <small className="p-error">{errors.location}</small>}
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
                                placeholder="Chọn độ phân giải"
                                className={errors.resolution ? 'p-invalid' : ''}
                            />
                            {errors.resolution && <small className="p-error">{errors.resolution}</small>}
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="fps">FPS (Khung hình/giây):</label>
                            <InputNumber id="fps" value={formData.fps} onValueChange={(e) => handleInputChange('fps', e.value || 0)} min={1} max={120} showButtons className={errors.fps ? 'p-invalid' : ''} />
                            {errors.fps && <small className="p-error">{errors.fps}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="status">Trạng thái:</label>
                            <Dropdown
                                id="status"
                                value={formData.status}
                                options={statusOptions}
                                onChange={(e) => {
                                    const selectedOption = statusOptions.find((option) => option.value === e.value);
                                    setFormData({
                                        ...formData,
                                        status: e.value as 'active' | 'inactive' | 'maintenance',
                                        status_name: selectedOption ? selectedOption.label : ''
                                    });
                                }}
                                placeholder="Chọn trạng thái"
                                className={errors.status ? 'p-invalid' : ''}
                            />
                            {errors.status && <small className="p-error">{errors.status}</small>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});

export default CameraForm;
