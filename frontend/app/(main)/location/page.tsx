'use client';
import EntityPageTemplate from "@/layout/components/pages/EntityPageTemplate";
import { useTranslation } from 'react-i18next';
interface Location {
    _id: string;
    location_code: string;
    location_name: string;
    description: string;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Location';
const TITLE = 'Locations';
const ENDPOINT = 'locations';
const DELETE_IDENTIFIER = 'location_code';


const LocationPage = () => {
    const { t } = useTranslation();
    const cols = [
        { field: 'location_code', header: `${t('Code')}`, sortable: true, style: { minWidth: '5rem' } },
        { field: 'location_name', header: `${t('Name')}`, sortable: true, style: { minWidth: '15rem' } },
        { field: 'description', header: `${t('Description')}`, style: { minWidth: '25rem' } }
    ]
    
    const fields = [
        { key: 'location_code' as keyof Location, label: `${t('Location Code')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'location_name' as keyof Location, label: `${t('Location Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },   
        { key: 'description' as keyof Location, label: `${t('Description')}`, type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
    ]
    return (
        <EntityPageTemplate<Location>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
        />
    );
};

export default LocationPage;
