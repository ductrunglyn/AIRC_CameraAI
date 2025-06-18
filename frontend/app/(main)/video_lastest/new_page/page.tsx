'use client';

import React from 'react';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { Tag } from 'primereact/tag';

import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';

interface Location {
    location_id: string;
    location_code: string;
    location_name: string;
    location_last_update_at: string | Date;
    location_display: string;
}

interface Camera {
    camera_id: string;
    camera_code: string;
    camera_name: string;
    camera_last_update_at: string | Date;
    location: Location;
    camera_display: string;
}

interface Video {
    _id: string;
    video_code: string;
    video_url: string;
    people_ids: string[];
    start_time: string | Date;
    end_time: string | Date;
    created_at: string | Date;
    updated_at: string | Date;
    camera: Camera;
}

const LABEL = 'Video';
const TITLE = 'Video Management';
const endpoint = 'videos';
const DELETE_IDENTIFIER = 'video_code';

const VideoManagement = () => {
    const { t } = useTranslation();
    const durationTemplate = (rowData: Video): React.ReactNode => {
        if (!rowData.start_time || !rowData.end_time) {
            return t('N/A');
        }
        const startTime = new Date(rowData.start_time);
        const endTime = new Date(rowData.end_time);
        const durationInSeconds = Math.floor((endTime.getTime() - startTime.getTime()) / 1000);
        if (durationInSeconds <= 0) {
            return t('N/A');
        }else{
            return `${durationInSeconds} ${t('sec(s)')}`;
        }
    };

    const peopleTemplate = (rowData: Video) => {
        if (!rowData.people_ids || rowData.people_ids.length === 0) {
            return <span>{t('No people found')}</span>;
        }

        return (
            <div>
                {rowData.people_ids.slice(0, 2).map((person_id, index) => (
                    <Tag key={index} severity={person_id === 'Unknown' ? 'warning' : 'info'} value={person_id} className="mr-1" />
                ))}
                {rowData.people_ids.length > 2 && <Tag severity="info" value={`+${rowData.people_ids.length - 2}`} />}
            </div>
        );
    };

    const statusTemplate = (rowData: Video) => {
        if (rowData.video_url) {
            return <Tag severity="success" value={t('Available')} />;
        } else {
            return <Tag severity="danger" value={t('Unavailable')} />;
        }
    };

    const cols = [
        { field: 'video_code', header: 'Video Code', style: { minWidth: '5rem' } },
        { field: 'camera.location.location_display', header: 'Location', style: { minWidth: '10rem' } },
        { field: 'camera.camera_display', header: 'Camera', style: { minWidth: '10rem' } },
        { field: 'start_time', header: 'Start Time', sortable: true, style: { minWidth: '10rem' }, body: (rowData: Video) => format(new Date(rowData.start_time), 'dd/MM/yyyy HH:mm:ss') },
        // { field: 'end_time', header: 'End Time', sortable: true, style: { minWidth: '10rem' }, body: (rowData: Video) => format(new Date(rowData.end_time), 'dd/MM/yyyy HH:mm:ss') },
        { header: 'Duration', sortable: true, style: { minWidth: '10rem' }, body: durationTemplate },
        { header: 'Appearances', style: { minWidth: '10rem' }, body: peopleTemplate },
        { header: 'Status', style: { minWidth: '10rem' }, body: statusTemplate },
    ];

    const fields = [
        { key: 'video_code' as keyof Video, label: 'Video Code', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
        // { key: 'camera_id' as keyof Video, label: 'Camera', type: 'foreignkey', searchClassNames: ['col-6'], saveClassNames: ['col-6'], endpoint: 'cameras', displayField: 'camera_display' },
        { key: 'start_time' as keyof Video, label: 'Start Time', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'end_time' as keyof Video, label: 'End Time', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        { key: 'camera.location.location_display' as keyof Video, label: 'Location', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
        // { key: 'people_ids' as keyof Video, label: 'People IDs', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] }
    ];
    return <EntityPageTemplate<Video> label={LABEL} title={TITLE} endpoint={endpoint} deleteIdentifier={DELETE_IDENTIFIER} cols={cols} fields={fields}/>;
};

export default VideoManagement;
