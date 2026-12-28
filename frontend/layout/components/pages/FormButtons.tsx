import React from 'react';
import { Button } from 'primereact/button';

interface FormButtonsProps {
    onSave: () => void;
    onCancel: () => void;
    t?: (key: string) => string;
    loading?: boolean;
    disabled?: boolean;
}

export function FormButtons({ onSave, onCancel, t = (key) => key, loading, disabled }: FormButtonsProps) {
    return (
        <div className="flex justify-content-end mt-3">
            {/* Lưu là hành động CHÍNH của biểu mẫu, nên dùng màu nhấn. Trước đây là
                p-button-success — lục nghĩa là "đã xong", dùng cho nút chưa bấm thì
                sai nghĩa, và lúc thật sự báo lưu thành công thì màu đó hết tác dụng. */}
            <Button label={t('Save')} icon="pi pi-check" onClick={onSave} className="mr-2" loading={loading} disabled={disabled} />
            <Button label={t('Cancel')} icon="pi pi-times" onClick={onCancel} className="p-button-text" />
        </div>
    );
}
