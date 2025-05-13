import { InputText } from 'primereact/inputtext';
import React, { useState, useRef, useEffect } from 'react';
import { z } from 'zod';
import SaveButton from '../components/SaveButton';
import WorkstationService from '@/modules/admin/service/WorkstationService';
import { Toast } from 'primereact/toast';
import RBAC from '@/app/api/RBAC';
import { Checkbox } from '@mui/material';
import { Base } from '@/types';

const formSchema = z.object({
    name: z.string().min(1, "Tên workstation là bắt buộc"),
    path: z.string().min(1, "Path là bắt buộc")
});

type WorkStationFormData = z.infer<typeof formSchema>;

interface ModifyWorkstationFormProps {
    workstation: Base.WorkstationData;
    _id: string;
    name: string;
    path: string;
    onClose: () => void;
}

const ModifyWorkstationForm: React.FC<ModifyWorkstationFormProps> = ({ _id, name, path, onClose }) => {
    const toast = useRef<Toast>(null);
    const permissions = RBAC();

    const [formData, setFormData] = useState<WorkStationFormData>({
        name: name,
        path: path,
    });

    const [errors, setErrors] = useState<Record<string, string>>({});
    const [successMessage, setSuccessMessage] = useState<string>('');

    useEffect(() => {
        setFormData({ name, path });
    }, [name, path]);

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
            const response = await WorkstationService.updateWorkstation(_id, formData.name, formData.path);
            if (response.success) {
                // Hiển thị thông báo thành công
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: response.message,
                    life: 3000,
                });

                // Reset form sau khi sửa thành công
                setFormData({ name: '', path: '' });
                onClose();
            }
        } catch (error) {
            console.error('Lỗi khi tạo máy trạm:', error);

            // Hiển thị thông báo lỗi
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Lỗi khi tạo máy trạm. Vui lòng thử lại.',
                life: 3000,
            });
        }
    };

    return (
      <div className="p-fluid" style={{ position: 'relative', minHeight: '20vh' }}>
          {/* Toast để hiển thị thông báo */}
          <Toast ref={toast} />
  
          <div className="formgrid grid">
              <div className="p-3">
                  <h3 style={{ marginBottom: '15px' }}>Thêm máy trạm</h3>
                  <div className="formgrid grid">
                      <div className="field col-12">
                          <label htmlFor="ip">IP:</label>
                          <InputText
                              id="name"
                              value={formData.name}
                              onChange={(e) => handleInputChange('name', e.target.value)}
                          />
                          {errors.name && <small className="p-error">{errors.name}</small>}
                      </div>
                      <div className="field col-12">
                          <label htmlFor="port">Port:</label>
                          <InputText
                              id="path"
                              value={formData.path}
                              onChange={(e) => handleInputChange('path', e.target.value)}
                          />
                          {errors.path && <small className="p-error">{errors.path}</small>}
                      </div>
                  </div>
              </div>
          </div>
          <div className="field-checkbox">
              <Checkbox />
              <label>Hoạt động</label>
          </div>
  
          <div style={{ width: '200px', marginLeft: '11px' }}>
              <SaveButton label="Submit" onClick={handleSubmit} permissions={permissions} />
          </div>
      </div>
  );
};

export default ModifyWorkstationForm;
