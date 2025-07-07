'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';
import { Tag } from 'primereact/tag';
import { format } from 'date-fns';

interface Person {
    _id: string;
    person_code: string;
    full_name: string;
    position: string;
    latest_image_version: number;
}

interface PersonAppearance {
    _id: string;
    video_id: string;
    person_id: string;
    capture_image_ids: string[];
    updated_at: string;
    created_at: string;
    person_info: Person;
    appearances: {
        start_time: string;
        end_time: string;
        behaviors: string[];
    }[];
}

const LABEL = 'Person Appearances';
const TITLE = 'Person Appearances';
const ENDPOINT = 'person-appearances';
const DELETE_IDENTIFIER = 'person_id';

const PersonAppearancePage = () => {
    const { t } = useTranslation();
    const cols = [
        { field: 'video_id', header: `${t('Video ID')}`, sortable: true, style: { minWidth: '10rem' } },
        { field: 'person_id_display', header: `${t('Person ID')}`, sortable: true, style: { minWidth: '10rem' } },
        { field: 'person_info.person_code', header: `${t('Person Code')}`, style: { minWidth: '5rem' } },
        { field: 'person_info.full_name', header: `${t('Full Name')}`, style: { minWidth: '10rem' } },
        { field: 'person_info.position', header: `${t('Position')}`, style: { minWidth: '5rem' } },
        {
            header: `${t('Start Time')}`,
            style: { minWidth: '8rem' },
            body: (rowData: PersonAppearance) => {
                try {
                    const start = format(new Date(rowData.appearances[0].start_time), 'dd/MM/yyyy HH:mm:ss');
                    return <span>{start}</span>;
                } catch {
                    return <span>--</span>;
                }
            }
        },
        {
            header: `${t('End Time')}`,
            style: { minWidth: '8rem' },
            body: (rowData: PersonAppearance) => {
                try {
                    const end = format(new Date(rowData.appearances[0].end_time), 'dd/MM/yyyy HH:mm:ss');
                    return <span>{end}</span>;
                } catch {
                    return <span>--</span>;
                }
            }
        },
        {
            header: `${t('Duration')}`,
            style: { minWidth: '5rem' },
            body: (rowData: PersonAppearance) => {
                try {
                    const start = new Date(rowData.appearances[0].start_time).getTime();
                    const end = new Date(rowData.appearances[0].end_time).getTime();
                    const seconds = Math.floor((end - start) / 1000);
                    return <span>{seconds} sec(s)</span>;
                } catch {
                    return <span>--</span>;
                }
            }
        },
        {
            header: `${t('Behaviors')}`,
            style: { minWidth: '8rem' },
            body: (rowData: PersonAppearance) => (rowData.appearances[0].behaviors?.length ? rowData.appearances[0].behaviors?.map((b, i) => <Tag key={i} value={b} className="mr-1" />) : <span>--</span>)
        },
        {
            header: `${t('Capture Images')}`,
            style: { minWidth: '10rem' },
            body: (rowData: PersonAppearance) => (rowData.capture_image_ids.length ? rowData.capture_image_ids.map((id, i) => <Tag key={i} value={id} className="mr-1" />) : <span>--</span>)
        },
    ];

    const fields = [
        { key: 'video_id' as keyof PersonAppearance, label: `${t('Video ID')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        { key: 'person_id' as keyof PersonAppearance, label: `${t('Person ID')}`, type: 'foreignkey', searchClassNames: ['col-6'], saveClassNames: ['col-6'], endpoint: 'people', displayField: 'person_display' }
        
    ];
    return <EntityPageTemplate<PersonAppearance> label={LABEL} title={TITLE} cols={cols} fields={fields} endpoint={ENDPOINT} deleteIdentifier={DELETE_IDENTIFIER} 
    foreignKeys={[
        {
            key: 'person_id',
            endpoint: 'people',
            displayField: 'person_display',
        }
    ]}/>;
};

export default PersonAppearancePage;
