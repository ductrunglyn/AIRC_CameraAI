import GenericButton from './GenericButton';

const EditButton = ({ label, onClick, permissions }: { label: string; onClick: () => void; permissions: string[] }) => {
    // Sửa không phải "thành công" — bỏ p-button-success. Dạng chữ để nút thao tác
    // trong hàng không lấn át chính dữ liệu của hàng đó.
    return <GenericButton label={label} icon="pi pi-pencil" className="p-button-rounded p-button-text mr-2" onClick={onClick} permissions={permissions} />;
};

export default EditButton;
