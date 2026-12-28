// File: frontend/app/%28main%29/camera/page.tsx
'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';
import { tenHanhVi, moTaHanhVi } from '@/modules/behavior/tenHanhVi';
interface Behavior {
    _id: string;
    behavior_code: string;
    behavior_name: string;
    description: string;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Behavior';
// const PLURAL = 'Behaviors';
const TITLE = 'Behaviors';
const ENDPOINT = 'behaviors';
const DELETE_IDENTIFIER = 'behavior_code';

const BehaviorPage = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language;
    const cols = [
        { field: 'behavior_code', header: `${t('Code')}`, sortable: true, style: { width: '7rem' } },
        // Tên gốc tiếng Anh trong CSDL là khoá máy AI tra cứu — chỉ dịch khi hiện
        // (xem modules/behavior/tenHanhVi.ts). Rê chuột vào tên để thấy tên gốc.
        {
            field: 'behavior_name',
            header: `${t('Name')}`,
            sortable: true,
            body: (row: Behavior) => <span title={row.behavior_name}>{tenHanhVi(row.behavior_name, lang)}</span>
        },
        // Bảng gọn (26/10/2026): mô tả cắt còn 2 dòng và tự ẩn khi bảng hẹp; bấm vào
        // dòng để xem đầy đủ cùng ngày tạo/cập nhật.
        {
            field: 'description',
            header: `${t('Description')}`,
            hideBelow: 'md' as const,
            body: (row: Behavior) => <span className="cell-clamp-2">{moTaHanhVi(row.behavior_name, row.description, lang)}</span>,
            detailBody: (row: Behavior) => moTaHanhVi(row.behavior_name, row.description, lang)
        }
    ];

    const fields = [
        { key: 'behavior_code' as keyof Behavior, label: `${t('Behavior Code')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'behavior_name' as keyof Behavior, label: `${t('Behavior Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'], required: true },
        { key: 'description' as keyof Behavior, label: `${t('Description')}`, type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
    ];
    return (
        <EntityPageTemplate<Behavior>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
            compact
            detailTitle={(r) => tenHanhVi(r.behavior_name, lang)}
        />
    );
};

export default BehaviorPage;
export type { Behavior }; // Exporting the Behavior type for potential use in other components or files
