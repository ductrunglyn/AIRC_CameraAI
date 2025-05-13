import { Checkbox } from '@mui/material';
import { InputText } from 'primereact/inputtext'
import React, { useState } from 'react'
import { z } from 'zod';
import SaveButton from '../../components/SaveButton';
import RBAC from '@/app/api/RBAC';
import { CreateWorkstation } from '@/app/api/WorkstationApi';
import { Toast } from 'primereact/toast';
import { useRef } from 'react';
import { useUserContext } from '@/layout/context/usercontext';
import { Permissions } from '@/enums/permissions.enums';



export default function CreateWorkstationForm() {

    const { user } = useUserContext();
        console.log('User:', user);
        const requiredPermissions = Permissions.ADD_WORKSTATION;
        if (!user || !user.permissions.includes(requiredPermissions) && !user?.grantAll) {
            return <div>Unauthorized</div>;
        }
    const toast = useRef<Toast>(null);



    const formSchema = z.object({
      name: z.string().min(1, "Tên workstation là bắt buộc"),
      workstation_link: z.string().min(1, "workstation link là bắt buộc")
    });
    
    type WorkStationFormData = z.infer<typeof formSchema>;
    const [formData, setFormData] = useState<WorkStationFormData>({
        name: '',
        workstation_link: '',
    });

    const [errors, setErrors] = useState<Record<string, string>>({});
    const handleInputChange = <K extends keyof WorkStationFormData>(key: K, value: WorkStationFormData[K]) => {
        setFormData({ ...formData, [key]: value });
        if (errors[key]) {
            const updatedErrors = { ...errors };
            delete updatedErrors[key];
            setErrors(updatedErrors);
        }
    };
    const handleSubmit = async () => {
        const result = formSchema.safeParse(formData);
    
        if (!result.success) {
            const validationErrors = result.error.errors.reduce((acc, error) => {
                acc[error.path[0]] = error.message;
                return acc;
            }, {} as Record<string, string>);
            setErrors(validationErrors);
            return;
        }
    
        setErrors({});
        try {
            console.log('Submitting form data:', result.data);
            const response = await CreateWorkstation(result.data); // Gửi dữ liệu đến API
            console.log('Response data:', response);

            if (response.success) {
                // Hiển thị thông báo thành công
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: response.message,
                    life: 3000,
                });
    
                // Reset form sau khi tạo thành công
                setFormData({ name: '', workstation_link: '' });
            }
        } catch (error) {
            console.error('Lỗi khi tạo máy trạm:', error);
    
            // Hiển thị thông báo lỗi
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Đã xảy ra lỗi khi tạo máy trạm',
                life: 3000,
            });
        }
    };
    
    return (
        <div className="p-fluid" style={{ position: 'relative', minHeight: '20vh' }}>
            {/* Toast để hiển thị thông báo */}
            <Toast ref={toast}  />
    
            <div className="formgrid grid">
                <div className="p-3">
                    <h3 style={{ marginBottom: '15px' }}>Thêm máy trạm</h3>
                    <div className="formgrid grid">
                        <div className="field col-12">
                            <label htmlFor="ip">Tên máy trạm:</label>
                            <InputText
                                id="name"
                                value={formData.name}
                                onChange={(e) => handleInputChange('name', e.target.value)}
                            />
                            {errors.name && <small className="p-error">{errors.name}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="port">workstation_link:</label>
                            <InputText
                                id="workstation_link"
                                value={formData.workstation_link}
                                onChange={(e) => handleInputChange('workstation_link', e.target.value)}
                            />
                            {errors.workstation_link && <small className="p-error">{errors.workstation_link}</small>}
                        </div>
                    </div>
                </div>
            </div>
            <div className="field-checkbox">
                <Checkbox />
                <label>Hoạt động</label>
            </div>
    
            <div style={{ width: '200px', marginLeft: '11px' }}>
                <SaveButton label="Submit" onClick={handleSubmit} permissions={user.permissions} />
            </div>
        </div>
    );
    
}
