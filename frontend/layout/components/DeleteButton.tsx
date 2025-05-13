import GenericButton from './GenericButton';

const DeleteButton = ({ label, onClick, permissions, selected }: { label: string; onClick: () => void; permissions: string[]; selected: any[] }) => {
    return (
        <GenericButton
            label={label}
            icon="pi pi-trash"
            className="p-button-danger"
            onClick={onClick}
            permissions={permissions}
            disabled={!selected || !selected.length}
        />
    );
};

export default DeleteButton;
