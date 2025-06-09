import EntityPageTemplate from "@/layout/components/pages/EntityPageTemplate";

interface Location {
    _id: string;
    location_code: string;
    location_name: string;
    description: string;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Location';
const TITLE = 'Locations';
const ENDPOINT = 'locations';
const DELETE_IDENTIFIER = 'location_code';

const cols = [
    { field: 'location_code', header: 'Code', sortable: true, style: { minWidth: '5rem' } },
    { field: 'location_name', header: 'Name', sortable: true, style: { minWidth: '15rem' } },
    { field: 'description', header: 'Description', style: { minWidth: '25rem' } }
]

const fields = [
    { key: 'location_code' as keyof Location, label: 'Location Code', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },
    { key: 'location_name' as keyof Location, label: 'Location Name', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-6'] },   
    { key: 'description' as keyof Location, label: 'Description', type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
]

const LocationPage = () => {
    return (
        <EntityPageTemplate<Location>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
        />
    );
};

export default LocationPage;
