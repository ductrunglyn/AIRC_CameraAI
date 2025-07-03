'use client';
import GenericButton from '@/layout/components/GenericButton';
import { BreadCrumb } from 'primereact/breadcrumb';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

const AccountInfo = () => {
    const { t } = useTranslation();
    const breadcrumbHome = { icon: 'pi pi-home', to: '/' };
    const breadcrumbItems = [{ label: `${t('User Info')}` }];
    const avatar = localStorage.getItem('avatar');
    const [formData, setFormData] = React.useState({
        fullName: '',
        username: '',
        role: '',
        gender: '',
        dob: '',
        phone: '',
        address: ''
    });
    const genders = [`${t('Male')}`, `${t('Female')}`, `${t('Other')}`];

    const [genderValue, setGenderValue] = useState(null);
    const handleChange = (e: { target: { name: any; value: any } }) => {
        const { name, value } = e.target;
        setFormData({ ...formData, [name]: value });
    };

    const handleSubmit = () => {
        if (window.confirm(`${t(`Are you sure you want to update your information?`)}`)) {
            console.log('Form Data:', formData);
        }
    };

    return (
        <div className="layout-main">
            <BreadCrumb home={breadcrumbHome} model={breadcrumbItems} />

            <div className="card">
                <div style={{ maxWidth: '800px', margin: 'auto', padding: '20px' }}>
                    <div style={{ marginBottom: '20px', textAlign: 'center' }}>
                        {avatar && <img
                            src={avatar}
                            alt="Avatar"
                            style={{
                                width: '100px',
                                height: '100px',
                                borderRadius: '50%',
                                objectFit: 'cover',
                                marginBottom: '10px'
                            }}
                        />}
                        <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 'bold' }}>{t('Personal Profile')}</h2>
                        <p style={{ margin: 0, color: '#666' }}>{t('Update your account information')}</p>
                    </div>
                    <form style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
                        <span className="p-float-label">
                            <InputText style={{ width: '100%' }} id="fullName" name="fullName" type="text" onChange={handleChange} />
                            <label htmlFor="fullName">{t('Full Name')}</label>
                        </span>
                        <span className="p-float-label">
                            <InputText style={{ width: '100%' }} id="username" name="username" type="text" onChange={handleChange} />
                            <label htmlFor="username">{t('Username')}</label>
                        </span>

                        <InputText name="role" value={t('Technician')} type="text" onChange={handleChange} readOnly />

                        <Dropdown value={genderValue} onChange={(e) => setGenderValue(e.value)} options={genders} placeholder={t('Choose Gender')} />

                        <h6>{t('Contact Information')}</h6>
                        <span className="p-float-label">
                            <InputText style={{ width: '100%' }} id="phone" name="phone" type="text" onChange={handleChange} />
                            <label htmlFor="phone">{t('Phone Number')}</label>
                        </span>
                        <span className="p-float-label">
                            <InputText style={{ width: '100%' }} id="address" name="address" type="text" onChange={handleChange} />
                            <label htmlFor="address">{t('Address')}</label>
                        </span>
                        {/* <input type="text" name="address" placeholder="Địa chỉ" value={formData.address} onChange={handleChange} style={inputStyle} /> */}
                        {/* <button
                type="button"
                onClick={handleSubmit}
                style={{
                    padding: '15px',
                    border: 'none',
                    borderRadius: '30px',
                    backgroundColor: 'linear-gradient(90deg, #6a11cb 0%, #2575fc 100%)',
                    color: 'white',
                    fontWeight: 'bold',
                    fontSize: '16px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
                    transition: 'all 0.3s ease-in-out'
                }}
            >
                Cập nhật
            </button> */}
                        <GenericButton label={t('Update')} onClick={handleSubmit}></GenericButton>
                    </form>
                </div>
            </div>
        </div>
    );
};

const inputStyle = {
    padding: '10px',
    border: '1px solid #ddd',
    borderRadius: '8px',
    fontSize: '16px',
    width: '100%'
};

export default AccountInfo;
