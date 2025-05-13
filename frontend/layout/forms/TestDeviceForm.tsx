import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import React, { useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { z } from 'zod';
import { ListWorkstations } from '@/app/api/WorkstationApi';
import { ListSampleTypes } from '@/app/api/SampleTypeApi';

const formSchema = z.object({
    device_name: z.string().min(1, "Tên thiết bị là bắt buộc"),
    device_code: z.string().min(1, "Mã thiết bị là bắt buộc"),
    device_protocol: z.string().min(1, "Loại kết nối là bắt buộc"),
    supplier: z.string().min(1, "Hãng sản xuất là bắt buộc"),
    warranty: z.optional(z.string()),
    sample_type_code: z.string().min(1, "Nhóm xét nghiệm là bắt buộc"),
    workstation: z.string().min(1, "Máy trạm kết nối là bắt buộc"),
});

type DeviceFormData = z.infer<typeof formSchema>;

const TestDeviceForm = forwardRef<{
    validateForm: () => boolean;
    formData: DeviceFormData;
    setInitialData: (data: DeviceFormData) => void;
}>((_, ref) => {
    const [formData, setFormData] = useState<DeviceFormData>({
        device_name: '',
        device_code: '',
        device_protocol: '',
        supplier: '',
        warranty: '',
        sample_type_code: '',
        workstation: '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [workstationOptions, setWorkstationOptions] = useState<{ label: string; value: string }[]>([]);
    const [loading, setLoading] = useState(false);
    const [sampleTypeOptions, setSampleTypeOptions] = useState<{ label: string; value: string }[]>([]);

    const protocolOptions = [
        { label: 'TCP Client', value: 'tcp_client' },
        { label: 'TCP Server', value: 'tcp_server' },
        { label: 'Serial', value: 'serial' },
    ];

    useEffect(() => {
        const fetchWorkstations = async () => {
            setLoading(true);
            try {
                const result = await ListWorkstations(); // Gọi API từ DeviceApi.tsx
                if (result) {
                    if (Array.isArray(result.data)) {
                        const formattedOptions = result.data.map((workstation: { name: string; _id: string }) => ({
                            label: workstation.name,
                            value: workstation._id,
                        }));
                        setWorkstationOptions(formattedOptions);
                    }

                }
            } catch (error) {
                console.error('Error fetching workstations:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchWorkstations();


        const fetchSampleType = async () => {
            setLoading(true);
            try {
                const result = await ListSampleTypes(); // Gọi API từ SampleTypeApi.tsx
                if (result) {
                    if (Array.isArray(result.data)) {
                        const formattedOptions = result.data.map((sampleType: { type_name: string; sample_type_code: string }) => ({
                            label: sampleType.type_name,
                            value: sampleType.sample_type_code,
                        }));
                        setSampleTypeOptions(formattedOptions);
                    }
                }
                
            } catch (error) {
                console.error('Error fetching sample type:', error);
                
            }
        }
        fetchSampleType();
    }, []);

    const handleInputChange = <K extends keyof DeviceFormData>(key: K, value: DeviceFormData[K]) => {
        setFormData({ ...formData, [key]: value });
        if (errors[key]) {
            const updatedErrors = { ...errors };
            delete updatedErrors[key];
            setErrors(updatedErrors);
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

        localStorage.setItem('testDeviceFormData', JSON.stringify(formData));
        localStorage.setItem('device_protocol', formData.device_protocol);
        setErrors({});
        return true;
    };

    useImperativeHandle(ref, () => ({
        validateForm,
        formData,
        setInitialData: (data: DeviceFormData) => {
            setFormData(data);
            setErrors({});
        },
    }));

    return (
        <div className="p-fluid" style={{ position: 'relative', minHeight: '40vh' }}>
            <div className="formgrid grid">
                <div className="p-3">
                    <h3 style={{ marginBottom: '15px' }}>Thông tin thiết bị xét nghiệm</h3>
                    <div className="formgrid grid">
                        <div className="field col-12">
                            <label htmlFor="device_name">Tên thiết bị:</label>
                            <InputText
                                id="device_name"
                                value={formData.device_name}
                                onChange={(e) => handleInputChange('device_name', e.target.value)}
                            />
                            {errors.device_name && <small className="p-error">{errors.device_name}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="device_code">Mã thiết bị:</label>
                            <InputText
                                id="device_code"
                                value={formData.device_code}
                                onChange={(e) => handleInputChange('device_code', e.target.value)}
                            />
                            {errors.device_code && <small className="p-error">{errors.device_code}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="supplier">Hãng sản xuất:</label>
                            <InputText
                                id="supplier"
                                value={formData.supplier}
                                onChange={(e) => handleInputChange('supplier', e.target.value)}
                            />
                            {errors.supplier && <small className="p-error">{errors.supplier}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="warranty">Hạn bảo hành:</label>
                            <InputText
                                id="warranty"
                                value={formData.warranty}
                                onChange={(e) => handleInputChange('warranty', e.target.value)}
                            />
                            {errors.warranty && <small className="p-error">{errors.warranty}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="device_protocol">Loại kết nối:</label>
                            <Dropdown
                                id="device_protocol"
                                value={formData.device_protocol}
                                options={protocolOptions}
                                onChange={(e) => handleInputChange('device_protocol', e.value)}
                                placeholder="Chọn loại kết nối"
                            />
                            {errors.device_protocol && <small className="p-error">{errors.device_protocol}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="sample_type_code">Mẫu xét nghiệm:</label>
                            <Dropdown
                                id="sample_type_code"
                                value={formData.sample_type_code}
                                options={sampleTypeOptions}
                                onChange={(e) => handleInputChange('sample_type_code', e.value)}
                                placeholder={loading ? "Đang tải..." : "Chọn mẫu xét nghiệm"}
                                disabled={loading}
                            />
                            {errors.sample_type_code && <small className="p-error">{errors.sample_type_code}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="workstation">Máy trạm kết nối:</label>
                            <Dropdown
                                id="workstation"
                                value={formData.workstation}
                                options={workstationOptions}
                                onChange={(e) => handleInputChange('workstation', e.value)}
                                placeholder={loading ? "Đang tải..." : "Chọn máy trạm"}
                                disabled={loading}
                            />
                            {errors.workstation && <small className="p-error">{errors.workstation}</small>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});

export default TestDeviceForm;
