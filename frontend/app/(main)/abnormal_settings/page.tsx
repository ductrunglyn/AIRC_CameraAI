'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';

interface AbnormalSetting {
    _id?: string;
    location_id: string;
    behavior_id: string;
    severity_id: string;
    description: string;
    created_at?: string;
    updated_at?: string;
}

const AbnormalSettingsPage = () => {
    const { t } = useTranslation();

    const LABEL = `${t('Abnormal Setting')}`;
    const TITLE = `${t('Abnormal Settings')}`;
    const ENDPOINT = 'abnormal-settings';
    // const DELETE_IDENTIFIER = 'description';

    const cols = [
        { field: 'location_display', header: `${t('Location')}`, style: { minWidth: '10rem' } },
        { field: 'behavior_display', header: `${t('Behavior')}`, style: { minWidth: '10rem' } },
        { field: 'severity_display', header: `${t('Severity')}`, style: { minWidth: '10rem' } },
        { field: 'description', header: `${t('Description')}`, style: { minWidth: '20rem' } }
    ];

    const fields = [
        { key: 'location_id' as keyof AbnormalSetting, label: `${t('Location')}`, type: 'foreignkey', searchClassNames: ['col-4'], saveClassNames: ['col-12'], endpoint: 'locations', displayField: 'location_display' },
        { key: 'behavior_id' as keyof AbnormalSetting, label: `${t('Behavior')}`, type: 'foreignkey', searchClassNames: ['col-4'], saveClassNames: ['col-12'], endpoint: 'behaviors', displayField: 'behavior_display' },
        { key: 'severity_id' as keyof AbnormalSetting, label: `${t('Severity')}`, type: 'foreignkey', searchClassNames: ['col-4'], saveClassNames: ['col-12'], endpoint: 'severities', displayField: 'severity_display' },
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
        />
    );
}

export default AbnormalSettingsPage;