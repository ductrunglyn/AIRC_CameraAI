// File: frontend/app/%28main%29/camera/page.tsx
'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';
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
    const { t } = useTranslation();
    const cols = [
        { field: 'behavior_code', header: `${t('Code')}`, sortable: true, style: { minWidth: '5rem' } },
        { field: 'behavior_name', header: `${t('Name')}`, sortable: true, style: { minWidth: '10rem' } },
        { field: 'description', header: `${t('Description')}`, style: { minWidth: '30rem' } }
    ];

    const fields = [
        { key: 'behavior_code' as keyof Behavior, label: `${t('Behavior Code')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'behavior_name' as keyof Behavior, label: `${t('Behavior Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'description' as keyof Behavior, label: `${t('Description')}`, type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
    ];
    return <EntityPageTemplate<Behavior> label={LABEL} title={TITLE} cols={cols} fields={fields} endpoint={ENDPOINT} deleteIdentifier={DELETE_IDENTIFIER} />;
};

export default BehaviorPage;
export type { Behavior }; // Exporting the Behavior type for potential use in other components or files
