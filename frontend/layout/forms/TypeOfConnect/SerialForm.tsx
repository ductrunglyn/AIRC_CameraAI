'use client';

import { InputText } from 'primereact/inputtext';
import React, { useState, forwardRef, useImperativeHandle } from 'react';
import { z } from 'zod';

const formSchema = z.object({
    port: z.string().min(1, 'Port là bắt buộc'),
    baud_rate: z.string().min(1, 'Baudrate là bắt buộc'),
    parity: z.string().min(1, 'Parity là bắt buộc'),
    data_bits: z.string().min(1, 'Databits là bắt buộc'),
    stop_bits: z.string().min(1, 'Stopbits là bắt buộc')
});

type SerialFormData = z.infer<typeof formSchema>;

const SerialForm = forwardRef<{
    validateForm: () => boolean;
    formData: SerialFormData;
    setInitialData: (data: SerialFormData) => void;
}>((_, ref) => {
    const [formData, setFormData] = useState<SerialFormData>({
        port: '',
        baud_rate: '',
        parity: '',
        data_bits: '',
        stop_bits: ''
    });
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleInputChange = <K extends keyof SerialFormData>(key: K, value: SerialFormData[K]) => {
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

        if (typeof window !== 'undefined') {
            localStorage.setItem('serialFormData', JSON.stringify(result.data));
        }

        setErrors({});
        return true;
    };

    useImperativeHandle(ref, () => ({
        validateForm,
        formData,
        setInitialData: (data: SerialFormData) => {
            setFormData(data);
            setErrors({});
        }
    }));

    return (
        <div className="p-fluid" style={{ position: 'relative', minHeight: '40vh' }}>
            <div className="formgrid grid">
                <div className="p-3">
                    <h3 style={{ marginBottom: '15px' }}>Cấu hình thông số kết nối</h3>
                    <div className="formgrid grid">
                        {['port', 'baud_rate', 'parity', 'data_bits', 'stop_bits'].map((key) => (
                            <div key={key} className="field col-12">
                                <label htmlFor={key}>{key.replace('_', ' ').toUpperCase()}:</label>
                                <InputText id={key} value={formData[key as keyof SerialFormData]} onChange={(e) => handleInputChange(key as keyof SerialFormData, e.target.value)} />
                                {errors[key] && <small className="p-error">{errors[key]}</small>}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
});

export default SerialForm;
