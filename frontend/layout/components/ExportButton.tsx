import GenericButton from './GenericButton';

const ExportButton = ({ label, onClick, permissions }: { label: string; onClick: () => void; permissions: string[] }) => {
    // Trước đây là p-button-help (tím). Xuất dữ liệu là việc phụ, không cần một
    // màu riêng của nó — dạng viền để nó lùi sau nút chính.
    return <GenericButton label={label} icon="pi pi-upload" className="p-button-outlined p-button-secondary" onClick={onClick} permissions={permissions} />;
};

export default ExportButton;
