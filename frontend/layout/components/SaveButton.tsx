import GenericButton from './GenericButton';

const SaveButton = ({ label, onClick, permissions }: { label: string; onClick: () => void; permissions: string[] }) => {
    return <GenericButton label={label} style={{ width: '200px' }} onClick={onClick} permissions={permissions} />;
};

export default SaveButton;
