import GenericButton from './GenericButton';

const NewButton = ({ label, onClick, permissions }: { label: string; onClick: () => void; permissions: string[] }) => {
    // Màu nhấn, không phải p-button-success. Lục nghĩa là "đã thành công"; dùng nó
    // cho nút mở biểu mẫu tạo mới thì lúc thật sự báo thành công màu đó chẳng còn
    // nói lên điều gì.
    return <GenericButton label={label} icon="pi pi-plus" className="mr-2" onClick={onClick} permissions={permissions} />;
};

export default NewButton;
