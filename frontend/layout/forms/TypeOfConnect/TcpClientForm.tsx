import { InputText } from 'primereact/inputtext';
import React, { useState, forwardRef, useImperativeHandle } from 'react';
import { z } from 'zod';

// Schema validation using Zod
const formSchema = z.object({
    ip: z.string().min(1, 'IP là bắt buộc'),
    port: z
        .string()
        .min(1, 'Port là bắt buộc')
        .regex(/^[0-9]+$/, 'Port phải là số')
});

type TcpClientFormData = z.infer<typeof formSchema>;

const TcpClientForm = forwardRef<{
    validateForm: () => boolean;
    formData: TcpClientFormData;
    setInitialData: (data: TcpClientFormData) => void;
}>((_, ref) => {
    const [formData, setFormData] = useState<TcpClientFormData>({
        ip: '',
        port: ''
    });

    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleInputChange = <K extends keyof TcpClientFormData>(key: K, value: TcpClientFormData[K]) => {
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

        // Nếu hợp lệ, lưu vào localStorage
        localStorage.setItem('tcpClientFormData', JSON.stringify(result.data));
        setErrors({});
        return true;
    };

    useImperativeHandle(ref, () => ({
        validateForm,
        formData,
        setInitialData: (data: TcpClientFormData) => {
            setFormData(data);
            setErrors({});
        }
    }));

    return (
        <div className="p-fluid" style={{ position: 'relative', minHeight: '20vh' }}>
            <div className="formgrid grid">
                <div className="p-3">
                    <h3 style={{ marginBottom: '15px' }}>Cấu hình TCP Client</h3>
                    <div className="formgrid grid">
                        <div className="field col-12">
                            <label htmlFor="ip">IP:</label>
                            <InputText id="ip" value={formData.ip} onChange={(e) => handleInputChange('ip', e.target.value)} />
                            {errors.ip && <small className="p-error">{errors.ip}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="port">Port:</label>
                            <InputText id="port" value={formData.port} onChange={(e) => handleInputChange('port', e.target.value)} />
                            {errors.port && <small className="p-error">{errors.port}</small>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});

export default TcpClientForm;
