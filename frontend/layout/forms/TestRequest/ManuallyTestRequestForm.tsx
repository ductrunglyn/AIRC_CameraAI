import { Calendar } from 'primereact/calendar';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { Button } from 'primereact/button';
import { useRef, useState } from 'react';
import { z } from 'zod';
import SaveButton from '../../components/SaveButton';
import RBAC from '@/app/api/RBAC';
import TransferComponent from '../TestServiceForm';
import { CreateTestRequest } from '@/app/api/TestRequestApi';
import { Toast } from 'primereact/toast';

const ManuallyTestRequestForm = () => {
    const permissions = RBAC();
    const toast = useRef<Toast>(null);

    const formSchema = z.object({
        patient_name: z.string().min(1, 'Họ tên là bắt buộc'),
        address: z.string().min(1, 'Địa chỉ là bắt buộc'),
        doctor: z.string().min(1, 'Bác sĩ chỉ định là bắt buộc'),
        department: z.string().min(1, 'Khoa là bắt buộc'),
        diagnosis: z.string().min(1, 'Chẩn đoán là bắt buộc'),
        gender: z.string().nullable(),
        dob: z.date().nullable(),
        number_insurance: z.string().min(1, 'Số thẻ BHYT là bắt buộc'),
        start_date: z.date().nullable(),
        end_date: z.date().nullable(),
        priority: z.string().min(1, 'Mức độ ưu tiên là bắt buộc').nullable()
    });

    type FormData = z.infer<typeof formSchema>;
    const [formData, setFormData] = useState<FormData>({
        patient_name: '',
        gender: null,
        dob: null,
        number_insurance: '',
        start_date: null,
        end_date: null,
        address: '',
        doctor: '',
        department: '',
        diagnosis: '',
        priority: null as string | null
    });

    const genderOptions = [
        { label: 'Nam', value: 'Nam' },
        { label: 'Nữ', value: 'Nữ' },
        { label: 'Khác', value: 'Khác' }
    ];

    const priorityOptions = [
        { label: 'Thường', value: 'Thường' },
        { label: 'Chăm sóc cấp 1', value: 'Chăm sóc cấp 1' },
        { label: 'Cấp cứu', value: 'Cấp cứu' }
    ];
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [sourceData, setSourceData] = useState<any[]>([]);
    const [targetData, setTargetData] = useState<any[]>([]);
    const handleInputChange = <K extends keyof FormData>(key: K, value: FormData[K]) => {
        setFormData({ ...formData, [key]: value });
        if (errors[key]) {
            const updatedErrors = { ...errors };
            delete updatedErrors[key];
            setErrors(updatedErrors);
        }
    };
    const handleDataChange = (newSourceData: any[], newTargetData: any[]) => {
        setSourceData(newSourceData);
        setTargetData(newTargetData);
    };
    const handleBlur = <K extends keyof FormData>(key: K) => {
        if (!formData[key]) {
            let fieldLabel = '';
            switch (key) {
                case 'patient_name':
                    fieldLabel = 'Họ tên';
                    break;
                case 'gender':
                    fieldLabel = 'Giới tính';
                    break;
                case 'doctor':
                    fieldLabel = 'Bác sĩ chỉ định';
                    break;
                case 'department':
                    fieldLabel = 'Khoa';
                    break;
                case 'priority':
                    fieldLabel = 'Mức ưu tiên';
                    break;
                default:
                    fieldLabel = 'Trường dữ liệu';
            }
            setErrors({ ...errors, [key]: `${fieldLabel} không được để trống` });
        }
    };

    const handleSubmit = async () => {
        const result = formSchema.safeParse(formData);

        if (!result.success) {
            console.log('Target Data:', targetData); // Log dữ liệu từ TransferComponent
            const validationErrors = result.error.errors.reduce((acc, error) => {
                acc[error.path[0]] = error.message;
                return acc;
            }, {} as Record<string, string>);
            setErrors(validationErrors);
            return;
        }

        setErrors({});

        const formattedData = {
            test_request: {
                doctor_infor: {
                    doctor_name: formData.doctor,
                    department: formData.department,
                    diagnostic: formData.diagnosis
                },
                patient_infor: {
                    patient_name: formData.patient_name,
                    dob: formData.dob ? formData.dob.toLocaleDateString('en-CA').split('T')[0] : '',
                    gender: formData.gender || '',
                    address: formData.address,
                    insurance_info: {
                        number_insurance: formData.number_insurance,
                        start_date: formData.start_date ? formData.start_date.toLocaleDateString('en-CA').split('T')[0] : '',
                        end_date: formData.end_date ? formData.end_date.toLocaleDateString('en-CA').split('T')[0] : ''
                    }
                },
                priority: priorityOptions.find((option) => option.value === formData.priority)?.label || null
            },
            test_lists: targetData.filter((item) => item.selected).map((item) => item.key) // Dựa trên giả định mỗi phần tử trong targetData có thuộc tính id
        };

        console.log('Formatted Form Data:', formattedData);
        try {
            const response = await CreateTestRequest(formattedData);
            console.log('Create Test Request Response:', response);
            const newMessage = response.message || 'Tạo yêu cầu xét nghiệm thất bại';
            if (response.success) {
                toast.current?.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: response.message,
                    life: 3000
                });
            } else {
                toast.current?.show({
                    severity: 'error',
                    summary: 'Lỗi',
                    detail: response.message,
                    life: 3000
                });
            }
        } catch (error) {
            console.error('An error occurred while create test request:', error);
            toast.current?.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Có lỗi xảy ra khi tạo yêu cầu xét nghiệm',
                life: 3000
            });
        }
    };

    // {
    //     "test_request": {
    //       "id_external_system": "EXT123456", // optional
    //       "doctor_infor": {
    //         "doctor_name": "Dr. John Doe",
    //         "department": "Cardiology",
    //         "diagnostic": "Hypertension"
    //       },
    //       "patient_infor": {
    //         "patient_name": "Jane Smith",
    //         "dob": "1985-05-15",
    //         "gender": "Nữ", // Nam, Nữ, Khác
    //         "address": "123 Main Street, Cityville",
    //         "insurance_info": {
    //           "number_insurance": "INS123456",
    //           "start_date": "2023-01-01",
    //           "end_date": "2025-01-01"
    //         },
    //         "priority": "Cấp cứu" // optional Thường/ Chăm sóc cấp 1, Cấp cứu
    //       }
    //       // "medical_record_code": "MR123456" // optinal ObjectID
    //     },
    //     "test_lists": ["67877cc086ca25528b20d306", "67877cc086ca25528b20d30b"] // at least 1 ObjectId
    //   }

    return (
        <div className="p-fluid" style={{ position: 'relative' }}>
            <Toast ref={toast} />

            <div className="formgrid grid">
                {/* Thông tin bệnh nhân */}
                <div className="col-12 md:col-6" style={{ minHeight: '340px', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', border: '1px solid #ddd', paddingRight: '15px' }}>
                    <h3 style={{ width: '100%', backgroundColor: '#e6f7ff', padding: '10px' }}>Thông tin bệnh nhân</h3>

                    <div className="formgrid grid">
                        <div className="field col-12 md:col-6 lg:col-4">
                            <label htmlFor="patient_name">Họ tên:</label>
                            <InputText id="patient_name" placeholder="Nguyễn Văn A" value={formData.patient_name} onChange={(e) => handleInputChange('patient_name', e.target.value)} onBlur={() => handleBlur('patient_name')} />
                            {errors.patient_name && <small className="p-error">{errors.patient_name}</small>}
                        </div>
                        <div className="field col-12 md:col-6 lg:col-4">
                            <label htmlFor="gender">Giới tính:</label>
                            <Dropdown id="gender" options={genderOptions} value={formData.gender} onChange={(e) => handleInputChange('gender', e.value)} placeholder="Chọn" />
                            {errors.gender && <small className="p-error">{errors.gender}</small>}
                        </div>
                        <div className="field col-12 md:col-6 lg:col-4">
                            <label htmlFor="dob">Ngày sinh:</label>
                            <Calendar id="dob" dateFormat="dd/mm/yy" value={formData.dob || null} onChange={(e) => handleInputChange('dob', e.value || null)} showIcon />
                        </div>
                        <div className="field col-12 md:col-6">
                            <label htmlFor="number_insurance">Số thẻ BHYT:</label>
                            <InputText id="number_insurance" placeholder="Nhập số thẻ BHYT" value={formData.number_insurance} onChange={(e) => handleInputChange('number_insurance', e.target.value)} />
                            {errors.number_insurance && <small className="p-error">{errors.number_insurance}</small>}
                        </div>
                        <div className="field col-6 md:col-3">
                            <label htmlFor="from">Hạn thẻ từ:</label>
                            <Calendar id="from" dateFormat="dd/mm/yy" value={formData.start_date || null} onChange={(e) => handleInputChange('start_date', e.value || null)} showIcon />
                        </div>
                        <div className="field col-6 md:col-3">
                            <label htmlFor="to">Đến:</label>
                            <Calendar id="to" dateFormat="dd/mm/yy" value={formData.end_date || null} onChange={(e) => handleInputChange('end_date', e.value || null)} showIcon />
                        </div>
                        <div className="field col-12">
                            <label htmlFor="address">Địa chỉ:</label>
                            <InputText id="address" placeholder="Nhập địa chỉ" value={formData.address} onChange={(e) => handleInputChange('address', e.target.value)} />
                            {errors.address && <small className="p-error">{errors.address}</small>}
                        </div>
                    </div>
                </div>

                <div className="col-12 md:col-6" style={{ minHeight: '340px', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', border: '1px solid #ddd', paddingLeft: '15px' }}>
                    <h3 style={{ width: '100%', backgroundColor: '#e6f7ff', padding: '10px' }}>Thông tin khám bệnh</h3>

                    <div className="formgrid grid">
                        <div className="field col-6">
                            <label htmlFor="doctor">Bác sĩ chỉ định:</label>
                            <InputText id="doctor" placeholder="Nhập tên bác sĩ" value={formData.doctor} onChange={(e) => handleInputChange('doctor', e.target.value)} onBlur={() => handleBlur('doctor')} />
                            {errors.doctor && <small className="p-error">{errors.doctor}</small>}
                        </div>
                        <div className="field col-6">
                            <label htmlFor="department">Khoa:</label>
                            <InputText id="department" placeholder="Nhập khoa" value={formData.department} onChange={(e) => handleInputChange('department', e.target.value)} onBlur={() => handleBlur('department')} />
                            {errors.department && <small className="p-error">{errors.department}</small>}
                        </div>

                        <div className="field col-12">
                            <label htmlFor="diagnosis">Chẩn đoán:</label>
                            <InputText id="diagnosis" placeholder="Nhập chẩn đoán sơ bộ" value={formData.diagnosis} onChange={(e) => handleInputChange('diagnosis', e.target.value)} />
                            {errors.diagnosis && <small className="p-error">{errors.diagnosis}</small>}
                        </div>
                        <div className="field col-12">
                            <label htmlFor="priority">Mức ưu tiên:</label>
                            <Dropdown id="priority" options={priorityOptions} value={formData.priority} onChange={(e) => handleInputChange('priority', e.value)} placeholder="Chọn mức ưu tiên" />
                            {errors.priority && <small className="p-error">{errors.priority}</small>}
                        </div>
                    </div>
                </div>

                {/* Thông tin khám bệnh */}

                <div className="col-12" style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', border: '1px solid #ddd', marginTop: '20px' }}>
                    <h3 style={{ width: '100%', backgroundColor: '#e6f7ff', padding: '10px' }}>Dịch vụ xét nghiệm</h3>

                    <TransferComponent onDataChange={handleDataChange} />
                </div>

                {/* Thông tin xét nghiệm */}
            </div>
            {/* Nút Submit */}
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    marginTop: '20px',
                    padding: '0 11px'
                }}
            >
                <div style={{ width: '200px' }}>
                    <SaveButton label="Lưu" onClick={handleSubmit} permissions={permissions} />
                </div>
            </div>
        </div>
    );
};

export default ManuallyTestRequestForm;
