'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { Tag } from 'primereact/tag';
import { useTranslation } from 'react-i18next';
import { hienThiHanhVi } from '@/modules/behavior/tenHanhVi';

interface AbnormalSetting {
    _id?: string;
    location_id: string;
    location_display?: string | null;
    behavior_display?: string | null;
    severity_display?: string | null;
    behavior_id: string;
    severity_id: string;
    description: string;
    created_at?: string;
    updated_at?: string;
}

const AbnormalSettingsPage = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language;

    const LABEL = `${t('Abnormal Setting')}`;
    const TITLE = `${t('Abnormal Settings')}`;
    const ENDPOINT = 'abnormal-settings';
    // const DELETE_IDENTIFIER = 'description';

    const daXoa = <Tag severity="warning" value={t('Deleted')} title={t('This item no longer exists — edit this row to choose another one')} />;

    const cols = [
        // Địa điểm/hành vi/mức độ đã bị xoá thì backend trả null (trước 2/10/2026
        // là câu tiếng Anh "Does not exist or has been deleted." in thẳng ra bảng).
        { field: 'location_display', header: `${t('Location')}`, body: (r: AbnormalSetting) => r.location_display ?? daXoa },
        { field: 'behavior_display', header: `${t('Behavior')}`, body: (r: AbnormalSetting) => (r.behavior_display ? hienThiHanhVi(r.behavior_display, lang) : daXoa) },
        { field: 'severity_display', header: `${t('Severity')}`, hideBelow: 'sm' as const, body: (r: AbnormalSetting) => r.severity_display ?? daXoa },
        // Bảng gọn (26/10/2026): mô tả cắt còn 2 dòng và tự ẩn khi bảng hẹp; bấm vào
        // dòng để xem đầy đủ cùng ngày tạo/cập nhật.
        { field: 'description', header: `${t('Description')}`, hideBelow: 'md' as const, body: (r: AbnormalSetting) => <span className="cell-clamp-2">{r.description}</span>, detailBody: (r: AbnormalSetting) => r.description }
    ];

    const fields = [
        { key: 'location_id' as keyof AbnormalSetting, label: `${t('Location')}`, type: 'foreignkey', searchClassNames: ['col-4'], saveClassNames: ['col-12'], endpoint: 'locations', displayField: 'location_display', required: true },
        { key: 'behavior_id' as keyof AbnormalSetting, label: `${t('Behavior')}`, type: 'foreignkey', searchClassNames: ['col-4'], saveClassNames: ['col-12'], endpoint: 'behaviors', displayField: 'behavior_display', required: true },
        { key: 'severity_id' as keyof AbnormalSetting, label: `${t('Severity')}`, type: 'foreignkey', searchClassNames: ['col-4'], saveClassNames: ['col-12'], endpoint: 'severities', displayField: 'severity_display', required: true },
        { key: 'description' as keyof AbnormalSetting, label: `${t('Description')}`, type: 'text', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
    ];

    return (
        <EntityPageTemplate<AbnormalSetting>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            // deleteIdentifier={DELETE_IDENTIFIER}
            foreignKeys={[
                { key: 'location_id', endpoint: 'locations', displayField: 'location_display' },
                { key: 'behavior_id', endpoint: 'behaviors', displayField: 'behavior_display' },
                { key: 'severity_id', endpoint: 'severities', displayField: 'severity_display' }
            ]}
            compact
            detailTitle={(r) => (r.behavior_display ? hienThiHanhVi(r.behavior_display, lang) : t('Details'))}
        />
    );
}

export default AbnormalSettingsPage;