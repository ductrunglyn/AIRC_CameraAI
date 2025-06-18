'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';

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

const cols = [
    { field: 'person_code', header: 'Code', sortable: true, style: { minWidth: '5rem' } },
    { field: 'full_name', header: 'Name', sortable: true, style: { minWidth: '14rem' } },
    { field: 'gender', header: 'Gender', sortable: true, style: { minWidth: '5rem' } },
    { field: 'birth_date', header: 'Birth Date', sortable: true, style: { minWidth: '10rem' }, body: (rowData: Person) => format(new Date(rowData.birth_date), 'dd/MM/yyyy') },
    { field: 'email', header: 'Email', style: { minWidth: '14rem' } },
    { field: 'phone_number', header: 'Phone Number', style: { minWidth: '10rem' } },
    { field: 'address', header: 'Address', style: { minWidth: '14rem' } },
    { field: 'position_display', header: 'Position', style: { minWidth: '10rem' } },
    { field: 'latest_image_version', header: 'Image Version', sortable: true, style: { minWidth: '5rem' }, className: 'text-center' }
];

const PersonManagements = () => {
    const { t } = useTranslation();
    const genderOptions = [
        { label: `${t('Male')}`, value: 'Male' },
        { label: `${t('Female')}`, value: 'Female' },
        { label: `${t('Other')}`, value: 'Other' }
    ];

    const fields = [
        { key: 'person_code' as keyof Person, label: 'Person Code', type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-6'] },
        { key: 'gender' as keyof Person, label: 'Gender', type: 'dropdown', options: genderOptions, searchClassNames: ['col-4'], saveClassNames: ['col-6'] },
        {
            key: 'birth_date' as keyof Person,
            label: 'Birth Date',
            type: 'calendar',
            searchClassNames: ['col-4'],
            saveClassNames: ['col-12'],
            tooltip: `Supported formats: 
    dd/MM/yyyy, 
    dd/MM, 
    MM/yyyy, 
    yyyy`
        },
        { key: 'full_name' as keyof Person, label: 'Full Name', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'email' as keyof Person, label: 'Email', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'phone_number' as keyof Person, label: 'Phone Number', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'address' as keyof Person, label: 'Address', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'position_id' as keyof Person, label: 'Position', type: 'foreignkey', searchClassNames: ['col-9'], saveClassNames: ['col-12'], endpoint: 'positions', displayField: 'position_display' },
        { key: 'latest_image_version' as keyof Person, label: 'Image Version', type: 'text', subtype: 'number', searchClassNames: ['col-3'], saveClassNames: ['col-12'] }
    ];

    return (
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
        />
    );
};

export default PersonManagements;
export type { Person };
