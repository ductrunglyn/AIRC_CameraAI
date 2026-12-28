'use client';
import EntityPageTemplate from "@/layout/components/pages/EntityPageTemplate";
import { useTranslation } from 'react-i18next';
interface Position {
    _id: string;
    position_code: string;
    position_name: string;
    description: string;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Position';
const TITLE = 'Positions';
const ENDPOINT = 'positions';
const DELETE_IDENTIFIER = 'position_code';


const PositionPage = () => {
    const { t } = useTranslation();
    const cols = [
        { field: 'position_code', header: `${t('Code')}`, sortable: true, style: { width: '7rem' } },
        { field: 'position_name', header: `${t('Name')}`, sortable: true },
        // Bảng gọn (26/10/2026): mô tả cắt còn 2 dòng và tự ẩn khi bảng hẹp; bấm vào
        // dòng để xem đầy đủ cùng ngày tạo/cập nhật.
        { field: 'description', header: `${t('Description')}`, hideBelow: 'md' as const, body: (r: Position) => <span className="cell-clamp-2">{r.description}</span>, detailBody: (r: Position) => r.description }
    ];
    const fields = [
        { key: 'position_code' as keyof Position, label: `${t('Position Code')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6']},
        { key: 'position_name' as keyof Position, label: `${t('Position Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'], required: true },
        { key: 'description' as keyof Position, label: `${t('Description')}`, type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
    ];
    return (
        <EntityPageTemplate<Position>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
            compact
            detailTitle={(r) => r.position_name}
        />
    );
};

export default PositionPage;
