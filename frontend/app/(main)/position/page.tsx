import EntityPageTemplate from "@/layout/components/pages/EntityPageTemplate";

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

const cols = [
    { field: 'position_code', header: 'Code', sortable: true, style: { minWidth: '5rem' }},
    { field: 'position_name', header: 'Name', sortable: true, style: { minWidth: '10rem' } },
    { field: 'description', header: 'Description', style: { minWidth: '30rem' } }
];
const fields = [
    { key: 'position_code' as keyof Position, label: 'Position Code', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6']},
    { key: 'position_name' as keyof Position, label: 'Position Name', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
    { key: 'description' as keyof Position, label: 'Description', type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
];

const PositionPage = () => {
    return (
        <EntityPageTemplate<Position>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
        />
    );
};

export default PositionPage;
