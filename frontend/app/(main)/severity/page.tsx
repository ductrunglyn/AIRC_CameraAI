'use client';
import EntityPageTemplate from "@/layout/components/pages/EntityPageTemplate";
import { useTranslation } from 'react-i18next';
interface Severity {
    _id: string;
    severity_code: string;
    severity_name: string;
    level: number;
    description: string;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Severity';
const PLURAL = 'Severities';
const TITLE = 'Severities';
const ENDPOINT = 'severities';
const DELETE_IDENTIFIER = 'severity_code';


const SeverityPage = () => {
    const { t } = useTranslation();
    const cols = [
        { field: 'severity_code', header: `${t('Code')}`, sortable: true, style: { width: '7rem' } },
        { field: 'severity_name', header: `${t('Name')}`, sortable: true },
        { field: 'level', header: `${t('Level')}`, sortable: true, style: { width: '6rem' }, className: 'text-center' },
        // Bảng gọn (26/10/2026): mô tả cắt còn 2 dòng và tự ẩn khi bảng hẹp; bấm vào
        // dòng để xem đầy đủ cùng ngày tạo/cập nhật.
        { field: 'description', header: `${t('Description')}`, hideBelow: 'md' as const, body: (r: Severity) => <span className="cell-clamp-2">{r.description}</span>, detailBody: (r: Severity) => r.description },
    ];
    
    const fields = [
        { key: 'severity_code' as keyof Severity, label: `${t('Code')}`, type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-4'] },
        { key: 'severity_name' as keyof Severity, label: `${t('Name')}`, type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-4'], required: true },
        { key: 'level' as keyof Severity, label: `${t('Level')}`, type: 'text', subtype: 'number', searchClassNames: ['col-4'], saveClassNames: ['col-4'], suggestionEndpoint: 'severities', required: true },
        { key: 'description' as keyof Severity, label: `${t('Description')}`, type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
    ];
    return (
        <EntityPageTemplate<Severity>
            label={LABEL}
            plural={PLURAL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
            compact
            detailTitle={(r) => r.severity_name}
        />
    );
};

export default SeverityPage;