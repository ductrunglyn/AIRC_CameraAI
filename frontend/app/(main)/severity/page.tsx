import EntityPageTemplate from "@/layout/components/pages/EntityPageTemplate";
interface Severity {
    _id: string;
    severity_code: string;
    severity_name: string;
    level: number;
    description: string;
    created_at: string;
    updated_at: string;
}

const LABEL = 'Severity';
const PLURAL = 'Severities';
const TITLE = 'Severities';
const ENDPOINT = 'severities';
const DELETE_IDENTIFIER = 'severity_code';

const cols = [
    { field: 'severity_code', header: 'Code', sortable: true, style: { minWidth: '5rem' } },
    { field: 'severity_name', header: 'Name', sortable: true, style: { minWidth: '5rem' } },
    { field: 'level', header: 'Level', sortable: true, style: { minWidth: '3rem' }, className: 'text-center' },
    { field: 'description', header: 'Description', style: { minWidth: '25rem' } },
];

const fields = [
    { key: 'severity_code' as keyof Severity, label: 'Code', type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-4'] },
    { key: 'severity_name' as keyof Severity, label: 'Name', type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-4'] },
    { key: 'level' as keyof Severity, label: 'Level', type: 'text', subtype: 'number', searchClassNames: ['col-4'], saveClassNames: ['col-4'], suggestionEndpoint: 'severities'},
    { key: 'description' as keyof Severity, label: 'Description', type: 'textarea', searchClassNames: ['col-12'], saveClassNames: ['col-12'] }
];

const SeverityPage = () => {
    return (
        <EntityPageTemplate<Severity>
            label={LABEL}
            plural={PLURAL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
        />
    );
};

export default SeverityPage;
export type { Severity }; // Exporting the Severity type for potential use in other components or files