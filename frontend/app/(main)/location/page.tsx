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
        { field: 'location_code', header: `${t('Code')}`, sortable: true, style: { width: '7rem' } },
        { field: 'location_name', header: `${t('Name')}`, sortable: true },
        // Bảng gọn (26/10/2026): mô tả cắt còn 2 dòng và tự ẩn khi bảng hẹp; bấm vào
        // dòng để xem đầy đủ cùng ngày tạo/cập nhật.
        { field: 'description', header: `${t('Description')}`, hideBelow: 'md' as const, body: (r: Location) => <span className="cell-clamp-2">{r.description}</span>, detailBody: (r: Location) => r.description }
    ]
    
    const fields = [
        { key: 'location_code' as keyof Location, label: `${t('Location Code')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'location_name' as keyof Location, label: `${t('Location Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'], required: true },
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
            compact
            detailTitle={(r) => r.location_name}
        />
    );
};

export default LocationPage;
