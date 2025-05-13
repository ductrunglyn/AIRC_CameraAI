'use client';
import React, { useState } from 'react';

import TestResultSideBar from '@/layout/components/TestResultSideBar';
import LabTestForm from '@/layout/forms/Patient/LabTestForm';
import PatientDetails from '@/layout/forms/Patient/PatientDetailForm';
import PatientList from '@/layout/components/TestResultSideBar';
export interface Patient {
    id: string;
    barcode: string;
    requestDate: string;
    status: string;
    completionDate: string;
    name: string;
    gender: string;
    age: number;
    healthCard: string;
    address: string;
    testResults: TestResult[];
}

export interface TestResult {
    index: string;
    result: string;
    referenceRange: string;
    unit: string;
    technician: string;
}

const ListTestResult: React.FC = () => {
    const [patients, setPatients] = useState<Patient[]>([
        {
            id: '12345678910',
            barcode: '12345678910',
            requestDate: '26-12-2024 08:30',
            status: 'Hoàn thành',
            completionDate: '26-12-2024 08:30',
            name: 'Nguyễn Đình Long',
            gender: 'Nam',
            age: 40,
            healthCard: 'SH4010120788817',
            address: 'Cầu Giấy - Hà Nội',
            testResults: [
                {
                    index: 'RBC',
                    result: '4.8',
                    referenceRange: '4.1 - 5.9',
                    unit: 'µL',
                    technician: 'hoant',
                },
                {
                    index: 'Hemoglobin',
                    result: '13.8',
                    referenceRange: '4.5 - 8.0',
                    unit: 'g/dL',
                    technician: 'hoant',
                },
            ],
        },
        {
            id: '23456789101',
            barcode: '23456789101',
            requestDate: '25-12-2024 09:15',
            status: 'Đang phân tích',
            completionDate: '',
            name: 'Trần Thị Hạnh',
            gender: 'Nữ',
            age: 35,
            healthCard: 'SH4010120788820',
            address: 'Ba Đình - Hà Nội',
            testResults: [
                {
                    index: 'WBC',
                    result: '7,500',
                    referenceRange: '4,000 - 11,000',
                    unit: 'µL',
                    technician: 'hoant',
                },
                {
                    index: 'PLT',
                    result: '220,000',
                    referenceRange: '150,000 - 450,000',
                    unit: 'µL',
                    technician: 'hoant',
                },
            ],
        },
        {
            id: '34567891012',
            barcode: '34567891012',
            requestDate: '24-12-2024 10:00',
            status: 'Hoàn thành',
            completionDate: '24-12-2024 12:00',
            name: 'Phạm Văn Nam',
            gender: 'Nam',
            age: 50,
            healthCard: 'SH4010120788835',
            address: 'Đống Đa - Hà Nội',
            testResults: [
                {
                    index: 'Hemoglobin',
                    result: '12.5',
                    referenceRange: '4.5 - 8.0',
                    unit: 'g/dL',
                    technician: 'hoant',
                },
                {
                    index: 'Lymphocytes',
                    result: '35',
                    referenceRange: '20 - 40',
                    unit: '%',
                    technician: 'hoant',
                },
            ],
        },
        {
            id: '45678910123',
            barcode: '45678910123',
            requestDate: '23-12-2024 14:30',
            status: 'Đang phân tích',
            completionDate: '',
            name: 'Lê Hoàng Minh',
            gender: 'Nam',
            age: 28,
            healthCard: 'SH4010120788848',
            address: 'Hoàng Mai - Hà Nội',
            testResults: [
                {
                    index: 'RBC',
                    result: '5.1',
                    referenceRange: '4.1 - 5.9',
                    unit: 'µL',
                    technician: 'hoant',
                },
                {
                    index: 'Monocytes',
                    result: '7',
                    referenceRange: '2 - 8',
                    unit: '%',
                    technician: 'hoant',
                },
            ],
        },
        {
            id: '56789101234',
            barcode: '56789101234',
            requestDate: '22-12-2024 16:00',
            status: 'Hoàn thành',
            completionDate: '22-12-2024 18:00',
            name: 'Vũ Thị Hoa',
            gender: 'Nữ',
            age: 45,
            healthCard: 'SH4010120788852',
            address: 'Hai Bà Trưng - Hà Nội',
            testResults: [
                {
                    index: 'PLT',
                    result: '180,000',
                    referenceRange: '150,000 - 450,000',
                    unit: 'µL',
                    technician: 'hoant',
                },
                {
                    index: 'PNeutrophils',
                    result: '65',
                    referenceRange: '40 - 70',
                    unit: '%',
                    technician: 'hoant',
                },
            ],
        },
    ]);
    

    const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

    const handlePatientSelect = (patient: Patient) => {
        setSelectedPatient(patient);
    };

    const handleApprove = () => {
        alert('Kết quả đã được duyệt!');
    };

    return (
        <div className="p-grid">
            <div className="p-col-3">
                <PatientList
                    patients={patients}
                    selectedPatient={selectedPatient}
                    onSelect={handlePatientSelect}
                />
            </div>
            <div className="p-col-9">
                <PatientDetails patient={selectedPatient} />
                {/* <LabTestForm patient={selectedPatient} onApprove={handleApprove} /> */}
            </div>
        </div>
    );
};

export default ListTestResult;
