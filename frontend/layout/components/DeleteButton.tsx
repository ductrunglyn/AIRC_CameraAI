import GenericButton from './GenericButton';

const DeleteButton = ({ label, onClick, permissions, selected }: { label: string; onClick: () => void; permissions: string[]; selected: any[] }) => {
    // Giữ sắc đỏ — đây là thao tác phá huỷ thật, đúng nghĩa của màu này. Nhưng để
    // dạng viền: nút hầu như luôn bị vô hiệu (chưa chọn dòng nào), một mảng đỏ đặc
    // nằm sẵn đó chỉ làm loãng cảnh báo.
    return <GenericButton label={label} icon="pi pi-trash" className="p-button-outlined p-button-danger" onClick={onClick} permissions={permissions} disabled={!selected || !selected.length} />;
};

export default DeleteButton;
