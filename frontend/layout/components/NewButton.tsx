import GenericButton from './GenericButton';

const NewButton = ({ label, onClick, permissions }: { label: string; onClick: () => void; permissions: string[] }) => {
    return <GenericButton label={label} icon="pi pi-plus" className="p-button-success mr-2" onClick={onClick} permissions={permissions} />;
};

export default NewButton;
