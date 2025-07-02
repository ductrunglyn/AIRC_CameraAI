// File: frontend/app/%28main%29/camera/page.tsx
'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';

interface Camera {
    _id: string;
    camera_code: string;
    camera_name: string;
    ip_address: string;
    port: number;
    connection_string: string;
    location_id: string;
    resolution: string;
    fps: number;
    status: string;
    created_at: string;
    updated_at: string;
}

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

const CameraPage = () => {
    const { t } = useTranslation();

    const LABEL = `${t('Camera')}`;
    const TITLE = `${t('Camera Management')}`;
    const ENDPOINT = 'cameras';
    const DELETE_IDENTIFIER = 'camera_code';

    const cols = [
        { field: 'camera_code', header: `${t('Code')}`, sortable: true, style: { minWidth: '5rem' } },
        { field: 'camera_name', header: `${t('Name')}`, sortable: true, style: { minWidth: '15rem' } },
        { field: 'ip_address', header: `${t('IP Address')}`, style: { minWidth: '5rem' } },
        { field: 'port', header: `${t('Port')}`, style: { minWidth: '5rem' } },
        { field: 'connection_string', header: `${t('URL String')}`, style: { minWidth: '10rem' } },
        { field: 'location_display', header: `${t('Location')}`, style: { minWidth: '12rem' } },
        { field: 'resolution', header: `${t('Resolution')}`, style: { minWidth: '7rem' } },
        { field: 'fps', header: `${t('FPS')}`, style: { minWidth: '3rem' }, className: 'text-center', sortable: true },
        { field: 'status', header: `${t('Status')}`, sortable: true, style: { minWidth: '5rem' } }
    ];

    const statusOptions = [
        { label: `${t('Active')}`, value: 'Active' },
        { label: `${t('Offline')}`, value: 'Offline' },
        { label: `${t('Maintenance')}`, value: 'Maintenance' },
        { label: `${t('Error')}`, value: 'Error' }
    ];
    const fields = [
        { key: 'camera_code' as keyof Camera, label: `${t('Camera Code')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'camera_name' as keyof Camera, label: `${t('Camera Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'ip_address' as keyof Camera, label: `${t('IP Address')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'port' as keyof Camera, label: `${t('Port')}`, type: 'text', subtype: 'number', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        {
            key: 'connection_string' as keyof Camera,
            label: `${t('URL String')}`,
            type: 'text',
            searchClassNames: ['col-6'],
            saveClassNames: ['col-4'],
            customCheckFunc: async (value: string) => {
                try {
                    const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/check-connection?url=${encodeURIComponent(value)}`);
                    const result = await res.json();
                    return result.data.status !== "error";
                } catch {
                    return false;
                }
            }
        },
        { key: 'resolution' as keyof Camera, label: `${t('Resolution')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'fps' as keyof Camera, label: `${t('FPS')}`, type: 'text', subtype: 'number', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'status' as keyof Camera, label: `${t('Status')}`, type: 'dropdown', options: statusOptions, searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'location_id' as keyof Camera, label: `${t('Location')}`, type: 'foreignkey', searchClassNames: ['col-12'], saveClassNames: ['col-4'], endpoint: 'locations', displayField: 'location_display' }
    ];
    return (
        <EntityPageTemplate<Camera>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
            foreignKeys={[
                {
                    key: 'location_id',
                    endpoint: 'locations',
                    displayField: 'location_display'
                }
            ]}
        />
    );
};

export default CameraPage;
