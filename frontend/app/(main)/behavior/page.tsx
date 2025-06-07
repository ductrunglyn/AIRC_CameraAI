'use client';
import React, { useRef } from 'react';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';

interface Behavior {
    _id: string;
    behavior_code: string;
    behavior_name: string;
    description: string;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Behavior';
const PLURAL = 'Behaviors';
const TITLE = 'Behaviors';

const cols = [
    { field: 'behavior_code', header: 'Code', sortable: true, style: { minWidth: '5rem' }},
    { field: 'behavior_name', header: 'Name', sortable: true, style: { minWidth: '10rem' } },
    { field: 'description', header: 'Description', style: { minWidth: '30rem' } }
];

const fields = [
    { key: 'behavior_code' as keyof Behavior, label: 'Behavior Code', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6']},
    { key: 'behavior_name' as keyof Behavior, label: 'Behavior Name', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
    { key: 'description' as keyof Behavior, label: 'Description', type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
];

const BehaviorPage = () => {
    const toast = useRef<any>(null);
    const crudOptions = {
        label: LABEL,
        endpoint: 'behaviors',
        toastRef: toast,
        successMessage: {
            read: 'Fetched successfully',
            create: 'Behavior added successfully',
            update: 'Behavior updated successfully',
            delete: 'Behavior deleted successfully'
        },
        errorMessage: {
            read: 'Failed to fetch behaviors',
            create: 'Failed to add behavior',
            update: 'Failed to update behavior',
            delete: 'Failed to delete behavior'
        }
    };

    return (
        <EntityPageTemplate<Behavior>
            label={LABEL}
            plural={PLURAL}
            title={TITLE}
            cols={cols}
            fields={fields}
            toastRef={toast}
            endpoint='behaviors'
            deleteIdentifier='behavior_code'
        />
    );
};

export default BehaviorPage;
