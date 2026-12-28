import { Dropdown } from 'primereact/dropdown';
import { useTranslation } from 'react-i18next';
import { useForeignKeyDropdown } from '../../../hooks/useForeignKeyDropdown';
import { hienThiHanhVi } from '@/modules/behavior/tenHanhVi';

/** Ô chọn một bản ghi liên kết (Vị trí, Camera, Chức vụ, Hành vi…).
 *
 *  Bấm vào là danh sách bung ra ngay, kèm ô lọc ở đầu — giống hệt ô "Select People"
 *  ở trang Video List.
 *
 *  Trước đây ô này dùng <AutoComplete>, và nó bắt người dùng làm một trong hai
 *  việc trước khi thấy được lựa chọn nào: gõ vài chữ, hoặc bấm trúng cái mũi tên
 *  nhỏ bên cạnh. Ai không biết trong đó có gì thì không biết phải gõ gì — mà đó
 *  chính là lúc người ta cần xem danh sách nhất.
 *
 *  Bỏ AutoComplete còn gỡ được ba thứ dễ hỏng đi kèm:
 *    - `forceSelection` + kiểm tra lúc rời ô: gõ gần đúng rồi rời ô là mất trắng
 *      lựa chọn, không báo gì.
 *    - Nút xoá tự đặt bằng toạ độ tuyệt đối tính từ offsetTop/offsetWidth của ô
 *      nhập — sai chỗ ngay khi cỡ chữ hay khoảng đệm đổi. Dropdown có sẵn showClear.
 *    - Nhãn gợi ý bị chèn HTML tô sáng, phải lần ngược tìm lại nhãn gốc mỗi lần
 *      chọn, nếu không phép so sánh chuỗi lúc rời ô sẽ xoá mất lựa chọn.
 */
export function ForeignKeySelect({
    value,
    onChange,
    onSelect,
    onClear,
    endpoint,
    displayField,
    onKeyDown,
    placeholder,
    className,
    invalid
}: {
    value: string | undefined;
    onChange: (id: string | undefined) => void;
    onSelect?: () => void;
    onClear?: () => void;
    endpoint: string; // ví dụ 'positions'
    displayField: string; // ví dụ 'position_display'
    onKeyDown?: (e: React.KeyboardEvent) => void;
    placeholder?: string;
    className?: string;
    invalid?: boolean;
}) {
    const { data, isLoading } = useForeignKeyDropdown(endpoint, displayField);
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language;
    // Tên hành vi lưu tiếng Anh (máy AI tra theo tên) — dịch khi hiện.
    const options =
        endpoint === 'behaviors'
            ? (data?.options ?? []).map((o: any) => ({ ...o, label: hienThiHanhVi(o.label, lang) }))
            : data?.options ?? [];

    return (
        <Dropdown
            value={value || null}
            options={options}
            optionLabel="label"
            optionValue="value"
            onChange={(e) => {
                const next = e.value ?? undefined;
                onChange(next);
                if (next) onSelect?.();
                else onClear?.();
            }}
            // `filter` chỉ bật khi danh sách đủ dài để phải tìm. Với ba bốn lựa chọn
            // thì ô tìm kiếm chỉ thêm một bước bấm vô ích.
            filter={options.length > 8}
            showClear={!!value}
            // PrimeReact 10.2.1 chưa có thuộc tính `loading` cho Dropdown, nên báo
            // trạng thái đang tải bằng chính chữ gợi ý.
            disabled={isLoading}
            placeholder={isLoading ? '…' : placeholder}
            onKeyDown={onKeyDown}
            className={`w-full${className ? ` ${className}` : ''}${invalid ? ' p-invalid' : ''}`}
            emptyMessage=" "
            emptyFilterMessage=" "
        />
    );
}
