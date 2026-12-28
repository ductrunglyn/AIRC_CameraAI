'use client';
import GenericButton from '@/layout/components/GenericButton';
import { set } from 'date-fns';
import { BreadCrumb } from 'primereact/breadcrumb';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const AccountInfo = () => {
    useEffect(() => {
        setFormData({
            name: currentUser.detail_user.name ?? '',
            username: currentUser.username ?? '',
            gender: currentUser.detail_user.gender ?? '',
            address: currentUser.detail_user.address ?? '',
            phone: currentUser.detail_user.phone ?? '',
            dob: currentUser.detail_user.birth_date ?? '',
            role: currentUser.grantAll ? t('Administrator') : t('Viewer')
        });
        // setGenderValue(formData.gender);
    }, []);

    const { t } = useTranslation();
    const breadcrumbHome = { icon: 'pi pi-home', to: '/' };
    const breadcrumbItems = [{ label: `${t('User Info')}` }];
    const [formData, setFormData] = React.useState({
        name: '',
        username: '',
        role: '',
        gender: '',
        dob: '',
        phone: '',
        address: ''
    });
    const genders = [
        { label: `${t('Male')}`, value: 'Male' },
        { label: `${t('Female')}`, value: 'Female' },
        { label: `${t('Other')}`, value: 'Other' }
    ];
    // Thiếu detail_user (đăng nhập theo đường khác, hoặc localStorage cũ) thì trang
    // sập "Application error" — đọc an toàn.
    const currentUser = (() => {
        try {
            const u = JSON.parse(localStorage.getItem('user') ?? '{}') ?? {};
            return { ...u, detail_user: u.detail_user ?? {} };
        } catch {
            return { detail_user: {} } as any;
        }
    })();

    const avatarSrc = currentUser.detail_user.avatar;
    // const [genderValue, setGenderValue] = useState<string>('');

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
                        {avatarSrc && (
                            <img
                                src={avatarSrc}
                                alt="Avatar"
                                style={{
                                    width: '100px',
                                    height: '100px',
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                    marginBottom: '10px'
                                }}
                            />
                        )}
                        <h2 className="display-title" style={{ margin: 0, fontSize: '1.5rem' }}>
                            {t('Personal Profile')}
                        </h2>
                        <p style={{ margin: 0, color: 'var(--text-color-secondary)' }}>{t('Update your account information')}</p>
                    </div>
                    <form style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
                        <span className="p-float-label">
                            <InputText value={formData.name} style={{ width: '100%' }} id="name" name="name" type="text" onChange={handleChange} />
                            <label htmlFor="name">{t('Full Name')}</label>
                        </span>
                        <span className="p-float-label">
                            <InputText value={formData.username} style={{ width: '100%' }} id="username" name="username" type="text" onChange={handleChange} />
                            <label htmlFor="username">{t('Username')}</label>
                        </span>

                        <InputText name="role" value={formData.role ?? t('Technician')} type="text" onChange={handleChange} readOnly />

                        <Dropdown value={formData.gender} onChange={(e) => setFormData({ ...formData, ['gender']: e.value })} options={genders} placeholder={t('Choose Gender')} />

                        <h6>{t('Contact Information')}</h6>
                        <span className="p-float-label">
                            <InputText value={formData.phone} style={{ width: '100%' }} id="phone" name="phone" type="text" onChange={handleChange} />
                            <label htmlFor="phone">{t('Phone Number')}</label>
                        </span>
                        <span className="p-float-label">
                            <InputText value={formData.address} style={{ width: '100%' }} id="address" name="address" type="text" onChange={handleChange} />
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
                    // `backgroundColor` KHÔNG nhận gradient — phải là `background`.
                    // Trước đây khai gradient vào backgroundColor nên CSS bỏ qua
                    // hoàn toàn: nút không có nền, chỉ còn chữ trắng nằm trên nền
                    // trang. Trên nền sáng thì trắng-trên-trắng, mất hẳn nút.
                    background: 'var(--primary-color)',
                    color: 'var(--primary-color-text)',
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
    border: '1px solid var(--surface-border)',
    borderRadius: '8px',
    fontSize: '16px',
    width: '100%'
};

export default AccountInfo;
