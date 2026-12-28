import { useQuyen } from '@/layout/hooks/useQuyen';
import React from 'react';
import { Button } from 'primereact/button';

interface SearchButtonsProps {
    label: string;
    openEditDialog: () => void;
    getAll: () => void;
    onSearch?: () => void;
    openAdvancedQueryPanel?: () => void;
    t?: (key: string) => string;
    noAdd?: boolean;
}

/** Hàng nút của khối lọc.
 *
 *  Trước đây bốn nút ở đây mang bốn màu khác nhau: "Thêm" xanh chàm, "Xoá bộ lọc"
 *  xám, "Áp dụng" XANH LỤC, "Truy vấn nâng cao" ĐỎ. Màu trong giao diện phải mang
 *  nghĩa — lục là thành công, đỏ là nguy hiểm hoặc phá huỷ. Tô đỏ cho một nút chỉ
 *  mở bảng truy vấn khiến người dùng ngần ngại bấm, mà lúc thật sự có nút xoá thì
 *  màu đỏ đã mất hết sức cảnh báo.
 *
 *  Giờ chỉ một nút được tô đặc — "Áp dụng", việc chính ở đây. Hai nút còn lại lùi
 *  về dạng viền và dạng chữ theo đúng mức quan trọng.
 */
export function SearchButtons({ label, openEditDialog, getAll, onSearch, openAdvancedQueryPanel, t = (key: string) => key, noAdd }: SearchButtonsProps) {
    // "Truy vấn nâng cao" gọi /…/advanced — chỉ quản trị (backend chặn với vai trò khác).
    const { chiXem } = useQuyen();
    return (
        <div className="flex flex-wrap align-items-center justify-content-end gap-2">
            {noAdd === undefined && <Button label={`${t('Add')} ${t(label)}`} icon="pi pi-plus" onClick={openEditDialog} className="mr-auto" />}

            <Button label={t('Clear Filters')} icon="pi pi-filter-slash" onClick={getAll} text severity="secondary" />
            {!chiXem && <Button label={t('Advanced Query')} icon="pi pi-code" onClick={openAdvancedQueryPanel} outlined severity="secondary" />}
            <Button label={t('Apply')} icon="pi pi-search" onClick={onSearch} />
        </div>
    );
}
