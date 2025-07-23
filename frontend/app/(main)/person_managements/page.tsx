'use client';
import React, { useState } from 'react';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { Button } from 'primereact/button';
import ImageDialog from '@/layout/components/pages/ImageDialog';

interface Person {
    _id: string;
    person_code: string;
    full_name: string;
    birth_date: string;
    gender: string;
    position_id: string;
    phone_number: string;
    email: string;
    address: string;
    latest_image_version: number;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Person';
const PLURAL = 'People';
const TITLE = 'Personnel Management';
const endpoint = 'people';
const DELETE_IDENTIFIER = 'person_code';

const PersonManagements = () => {
    const { t } = useTranslation();
    const [displayImageDialog, setDisplayImageDialog] = useState(false);
    const [currentPerson, setCurrentPerson] = useState<Person | null>(null);

    const cols = [
        { field: 'person_code', header: `${t('Code')}`, sortable: true, style: { minWidth: '5rem' } },
        { field: 'full_name', header: `${t('Name')}`, sortable: true, style: { minWidth: '14rem' } },
        { field: 'gender', header: `${t('Gender')}`, sortable: true, style: { minWidth: '5rem' } },
        {
            field: 'birth_date',
            header: `${t('Birth Date')}`,
            sortable: true,
            style: { minWidth: '10rem' },
            body: (rowData: Person) => {
                if (!rowData.birth_date) return '';
                try {
                    return format(new Date(rowData.birth_date ?? ''), 'dd/MM/yyyy');
                } catch (error) {
                    return `${t('Invalid Date format')}`;
                }
            }
        },
        { field: 'email', header: `${t('Email')}`, style: { minWidth: '14rem' } },
        { field: 'phone_number', header: `${t('Phone Number')}`, style: { minWidth: '10rem' } },
        { field: 'address', header: `${t('Address')}`, style: { minWidth: '14rem' } },
        { field: 'position_display', header: `${t('Position')}`, style: { minWidth: '10rem' } },
        { field: 'latest_image_version', header: `${t('Latest Image Version')}`, sortable: true, style: { minWidth: '5rem' }, className: 'text-center' }
    ];
    const genderOptions = [
        { label: `${t('Male')}`, value: 'Male' },
        { label: `${t('Female')}`, value: 'Female' },
        { label: `${t('Other')}`, value: 'Other' }
    ];

    const fields = [
        { key: 'person_code' as keyof Person, label: `${t('Person Code')}`, type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-6'] },
        { key: 'gender' as keyof Person, label: `${t('Gender')}`, type: 'dropdown', options: genderOptions, searchClassNames: ['col-4'], saveClassNames: ['col-6'] },
        {
            key: 'birth_date' as keyof Person,
            label: `${t('Birth Date')}`,
            type: 'calendar',
            searchClassNames: ['col-4'],
            saveClassNames: ['col-12'],
            tooltip: `Supported formats: 
    dd/MM/yyyy, 
    dd/MM, 
    MM/yyyy, 
    yyyy`
        },
        { key: 'full_name' as keyof Person, label: `${t('Full Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'email' as keyof Person, label: `${t('Email')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'phone_number' as keyof Person, label: `${t('Phone Number')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'address' as keyof Person, label: `${t('Address')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'position_id' as keyof Person, label: `${t('Position')}`, type: 'foreignkey', searchClassNames: ['col-9'], saveClassNames: ['col-12'], endpoint: 'positions', displayField: 'position_display' },
        { key: 'latest_image_version' as keyof Person, label: `${t('Latest Image Version')}`, type: 'text', subtype: 'number', searchClassNames: ['col-3'], saveClassNames: ['col-12'] }
    ];

    const openImageDialog = (rowData: Person) => {
        console.log('Opening image dialog for:', rowData);
        setDisplayImageDialog(true);
        setCurrentPerson(rowData);
    };

    const hideImageDialog = () => {
        setDisplayImageDialog(false);
        setCurrentPerson(null);
    };

    return (
        <>
            <EntityPageTemplate<Person>
                label={LABEL}
                plural={PLURAL}
                title={TITLE}
                cols={cols}
                fields={fields}
                endpoint={endpoint}
                deleteIdentifier={DELETE_IDENTIFIER}
                foreignKeys={[
                    {
                        key: 'position_id',
                        endpoint: 'positions',
                        displayField: 'position_display'
                    }
                ]}
                customActions={{
                    mode: 'add',
                    buttons: [(rowData: Person) => <Button key="image" icon="pi pi-image" className="p-button-text" onClick={() => openImageDialog(rowData)} tooltip="View Images" />]
                }}
            />
            {currentPerson && <ImageDialog visible={displayImageDialog} onHide={hideImageDialog} personId={currentPerson._id} latestVersion={currentPerson.latest_image_version} />}
        </>
    );
};

export default PersonManagements;
export type { Person };
