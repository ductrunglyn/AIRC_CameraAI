'use client';

import { useQuyen } from '@/layout/hooks/useQuyen';
import React, { useEffect, useRef, useState } from 'react';
import { DataTable, DataTableSortEvent, DataTableValueArray } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { DTPaginator } from './DTPaginator';
// import { ActionButtons } from './ActionButtons';
import '../../../styles/layout/layout.scss';
import { format } from 'date-fns';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Menu } from 'primereact/menu';
import { MenuItem } from 'primereact/menuitem';

interface ColumnConfig<T> {
    field?: string;
    header: string;
    sortable?: boolean;
    className?: string;
    style?: React.CSSProperties;
    body?: (rowData: T) => React.ReactNode;
    /** Ẩn cột khi BẢNG hẹp hơn mốc này (sm 520, md 700, lg 840 px; xem
     *  _identity.scss) — cột phụ nhường chỗ để bảng khỏi cuộn ngang. Trang dùng
     *  mốc này nên có hộp chi tiết (rowDetail) để vẫn xem được cột đã ẩn. */
    hideBelow?: 'sm' | 'md' | 'lg';
    /** Chỉ hiện trong hộp chi tiết, không thành cột trong bảng (bảng gọn). */
    detailOnly?: boolean;
    /** Không đưa vào hộp chi tiết (vd. ô ảnh nhỏ, nút chọn nhanh). */
    noDetail?: boolean;
    /** Cách hiện trong hộp chi tiết, nếu khác ô trong bảng (vd. mô tả đầy đủ
     *  thay vì bị cắt còn 2 dòng). */
    detailBody?: (rowData: T) => React.ReactNode;
}

/** Lấy giá trị theo đường dẫn "camera.location.location_display". */
const layTheoDuong = (obj: any, duong?: string) => (duong ? duong.split('.').reduce((o, k) => (o == null ? o : o[k]), obj) : undefined);

interface EntityTableProps<T> {
    data: DataTableValueArray;
    loading: boolean;
    columns: ColumnConfig<T>[];
    totalRecords: number;
    emptyMessage: string;
    dataKey: string;
    sortField: string | undefined;
    sortOrder: 1 | 0 | -1 | null | undefined;
    onSort: (event: DataTableSortEvent) => void;
    onPageChange: (e: any) => void;
    rowsPerPage: number;
    /** Trang hiện tại, TÍNH TỪ 0 (trang đầu = 0). */
    currentPage: number;
    onEdit?: (rowData: T) => void;
    onDelete?: (rowData: T) => void;
    label: string;
    plural?: string;
    customActions?: {
        mode: 'replace' | 'add';
        buttons: ((rowData: T) => React.ReactNode)[];
    };
    /** Bấm vào dòng (không phải vào nút) — vd. mở hộp chi tiết. */
    onRowClick?: (rowData: T) => void;
    /** Bỏ hai cột Được tạo / Cập nhật lúc (trang đã đưa chúng vào hộp chi tiết). */
    hideTimestamps?: boolean;
    /** Bảng gọn (26/10/2026): chỉ giữ vài cột cơ bản, bỏ cột ngày tạo/cập nhật,
     *  và bấm vào một dòng mở hộp chi tiết dựng sẵn từ CHÍNH danh sách cột —
     *  mọi cột (kể cả cột detailOnly và cột đang ẩn vì bảng hẹp), ngày tạo/cập
     *  nhật, cùng các nút thao tác có chữ. Trang có onRowClick riêng thì dùng
     *  cái của trang. */
    compact?: boolean;
    /** Tiêu đề hộp chi tiết dựng sẵn (mặc định "Chi tiết"). */
    detailTitle?: (rowData: T) => React.ReactNode;
    t: (key: string) => string;
}

export function EntityTable<T>({
    data,
    loading,
    columns,
    totalRecords,
    emptyMessage,
    dataKey,
    sortField,
    sortOrder,
    onSort,
    onPageChange,
    rowsPerPage,
    currentPage,
    onEdit,
    onDelete,
    label,
    plural,
    customActions,
    onRowClick,
    hideTimestamps,
    compact,
    detailTitle,
    t = (key: string) => key
}: EntityTableProps<T>) {
    /** Ngày và giờ tách làm hai phần: ngày đọc trước, giờ mờ hơn đi kèm.
     *
     *  Cột cũ in "14/09/2025 12:07:31" đậm ngang tên bản ghi và bị ngắt thành hai
     *  dòng, làm mỗi hàng cao gấp rưỡi trong khi mốc thời gian chỉ là dữ liệu tra
     *  cứu. Giây cũng bỏ đi — không ai lọc bản ghi theo giây. */
    const dateTimeTemplate = (dateTimeStr: string) => {
        if (!dateTimeStr) return <span className="cell-datetime">—</span>;
        try {
            const d = new Date(dateTimeStr);
            return (
                <span className="cell-datetime">
                    {format(d, 'dd/MM/yyyy')} <span className="cell-datetime-time">{format(d, 'HH:mm')}</span>
                </span>
            );
        } catch (error) {
            return <span className="cell-datetime">{t('Invalid DateTime format')}</span>;
        }
    };

    const emptyTemplate = () => (
        <div className="flex flex-column align-items-center justify-content-center py-6 gap-2">
            <i className="pi pi-inbox text-4xl" style={{ color: 'var(--text-color-secondary)', opacity: 0.5 }} />
            <span style={{ color: 'var(--text-color-secondary)' }}>{t(emptyMessage)}</span>
        </div>
    );

    // Màn hình hẹp (điện thoại): cột Thao tác ghim bên phải với 3–4 biểu tượng
    // chiếm gần nửa bề ngang, che mất cột tên; biểu tượng lại không có chữ, và
    // tooltip không hiện khi chạm. Từ 2/10/2026 gộp thành MỘT nút "⋯" mở menu có
    // chữ đầy đủ. Màn hình rộng giữ nguyên hàng biểu tượng.
    const [hep, setHep] = useState(false);
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 768px)');
        const cap = () => setHep(mq.matches);
        cap();
        mq.addEventListener('change', cap);
        return () => mq.removeEventListener('change', cap);
    }, []);
    const menuRef = useRef<Menu>(null);
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);

    // Người xem: bỏ mọi nút ghi (bút chì = sửa, thùng rác = xoá), dù là nút mặc
    // định hay nút riêng của trang. Nút chỉ để xem (phát video, chi tiết) giữ lại.
    // Backend cũng chặn các lệnh này — ở đây chỉ để khỏi bày nút bấm vào là lỗi.
    const { chiXem } = useQuyen();
    const laNutGhi = (b: React.ReactNode) => React.isValidElement(b) && (['edit_button', 'delete_button'].includes(String(b.key)) || /pi-(pencil|trash)\b/.test(String((b.props as any)?.icon ?? '')));

    const nutCuaDong = (rowData: T) => {
        let buttons: React.ReactNode[] = [
            <Button key="edit_button" icon="pi pi-pencil" onClick={() => onEdit && onEdit(rowData)} text rounded className="mr-2" tooltip={t('Edit')} tooltipOptions={{ position: 'top' }} />,
            <Button key="delete_button" icon="pi pi-trash" onClick={() => onDelete && onDelete(rowData)} text rounded severity="danger" tooltip={t('Delete')} tooltipOptions={{ position: 'top' }} />
        ];
        if (customActions) {
            if (customActions.mode === 'replace') {
                buttons = customActions.buttons.map((button) => button(rowData));
            } else if (customActions.mode === 'add') {
                buttons.unshift(...customActions.buttons.map((button) => button(rowData)));
            }
        }
        return chiXem ? buttons.filter((b) => !laNutGhi(b)) : buttons;
    };

    // Đọc lại chính các nút thao tác (biểu tượng, chữ gợi ý, hành động) để dựng
    // menu "⋯" trên điện thoại và hàng nút có chữ trong hộp chi tiết — trang nào
    // thêm nút riêng cũng tự có mặt ở cả hai chỗ.
    const mucMenu = (buttons: React.ReactNode[]): MenuItem[] =>
        buttons.flatMap((b) => {
            if (!React.isValidElement(b)) return [];
            const p: any = b.props;
            // Nút tự viết (không phải <Button>) khai sẵn mục menu của mình qua
            // prop `menuItem` — vd. NutXemVideo ở trang Lượt xuất hiện.
            if (p?.menuItem) return [p.menuItem as MenuItem];
            if (!p?.onClick && !p?.disabled) return [];
            // Một số nút gọi e.stopPropagation() — đưa vào một sự kiện giả cho an toàn.
            const suKien = { stopPropagation() {}, preventDefault() {}, currentTarget: null, target: null };
            return [
                {
                    label: String(p.tooltip ?? p.label ?? p['aria-label'] ?? ''),
                    icon: p.icon,
                    disabled: !!p.disabled || !p.onClick,
                    className: p.severity === 'danger' || String(p.className ?? '').includes('danger') ? 'menu-item-danger' : undefined,
                    command: () => p.onClick?.(suKien)
                }
            ];
        });

    const actionTemplate = (rowData: T) => {
        const buttons = nutCuaDong(rowData);
        if (hep) {
            const items = mucMenu(buttons);
            if (items.length === buttons.length) {
                return (
                    <Button
                        icon="pi pi-ellipsis-h"
                        text
                        rounded
                        aria-label={t('Actions')}
                        onClick={(e) => {
                            setMenuItems(items);
                            menuRef.current?.toggle(e);
                        }}
                    />
                );
            }
        }
        return <div className="flex justify-content-center align-items-center gap-1">{buttons}</div>;
    };

    // ===== Hộp chi tiết dựng sẵn (compact) =====================================
    // Giữ bản ghi rồi tra lại trong `data` theo dataKey, nên sửa xong mở lại là
    // thấy giá trị mới; bản chụp chỉ dùng khi dòng đã rời trang hiện tại.
    const [chiTiet, setChiTiet] = useState<T | null>(null);
    const dongChiTiet = chiTiet ? (data as any[]).find((r) => r?.[dataKey] === (chiTiet as any)[dataKey]) ?? chiTiet : null;
    const dongLai = () => setChiTiet(null);
    const moChiTiet = onRowClick ?? (compact ? (row: T) => setChiTiet(row) : undefined);
    const anCotThoiGian = hideTimestamps || compact;

    const oChiTiet = (nhan: React.ReactNode, giaTri: React.ReactNode, key: React.Key) => (
        <div key={key} className="col-6 py-2">
            <div className="text-sm" style={{ color: 'var(--text-color-secondary)' }}>
                {nhan}
            </div>
            <div className="font-medium" style={{ overflowWrap: 'anywhere' }}>
                {giaTri === '' || giaTri === null || giaTri === undefined ? '—' : giaTri}
            </div>
        </div>
    );

    const hopChiTiet = () => {
        const row = dongChiTiet;
        if (!row) return null;
        const items = mucMenu(nutCuaDong(row));
        // Đóng hộp chi tiết TRƯỚC rồi mới làm việc của nút: Sửa/Xoá/Xem video đều
        // mở hộp thoại riêng của trang.
        const chay = (it: MenuItem) => () => {
            dongLai();
            it.command?.({ originalEvent: {} as any, item: it });
        };
        const laXoa = (it: MenuItem) => it.className === 'menu-item-danger';
        const laSua = (it: MenuItem) => String(it.icon ?? '').includes('pi-pencil');
        const r: any = row;
        return (
            <>
                <div className="grid">
                    {columns.filter((c) => !c.noDetail && c.header).map((c, i) => oChiTiet(t(c.header), c.detailBody ? c.detailBody(row) : c.body ? c.body(row) : (layTheoDuong(r, c.field) as React.ReactNode), c.field ?? `ct-${i}`))}
                    {r.created_at !== undefined && oChiTiet(t('Created At'), dateTimeTemplate(r.created_at), 'created_at')}
                    {r.updated_at !== undefined && oChiTiet(t('Updated At'), dateTimeTemplate(r.updated_at), 'updated_at')}
                </div>
                {items.length > 0 && (
                    <div className="flex flex-wrap gap-2 justify-content-between align-items-center pt-3 mt-2" style={{ borderTop: '1px solid var(--surface-border)' }}>
                        <div className="flex flex-wrap gap-2">
                            {items.filter(laXoa).map((it, i) => (
                                <Button key={`x${i}`} label={String(it.label)} icon={it.icon as string} severity="danger" text disabled={!!it.disabled} onClick={chay(it)} />
                            ))}
                        </div>
                        <div className="flex flex-wrap gap-2 justify-content-end">
                            {items
                                .filter((it) => !laXoa(it))
                                .map((it, i) => (
                                    <Button key={`n${i}`} label={String(it.label)} icon={it.icon as string} outlined={!laSua(it)} disabled={!!it.disabled} onClick={chay(it)} />
                                ))}
                        </div>
                    </div>
                )}
            </>
        );
    };

    return (
        <div className="filter-card">
            <Menu model={menuItems} popup ref={menuRef} />
            {compact && !onRowClick && (
                <Dialog
                    visible={!!dongChiTiet}
                    onHide={dongLai}
                    header={dongChiTiet && detailTitle ? detailTitle(dongChiTiet) : t('Details')}
                    style={{ width: '40rem' }}
                    breakpoints={{ '768px': '95vw' }}
                    modal
                    dismissableMask
                    draggable={false}
                    resizable={false}
                >
                    {hopChiTiet()}
                </Dialog>
            )}
            <div className="entity-table-wrap">
                <DataTable
                    value={data}
                    loading={loading}
                    paginator={false}
                    rows={rowsPerPage}
                    totalRecords={totalRecords}
                    dataKey={dataKey}
                    sortField={sortField}
                    sortOrder={sortOrder}
                    onSort={onSort}
                    // Bỏ p-datatable-gridlines: kẻ đủ bốn cạnh mỗi ô làm bảng thành
                    // bảng tính. Chỉ còn vạch ngăn ngang, khai trong _identity.scss.
                    // size="small" cho nhiều hàng lọt màn hình hơn mà vẫn dễ bấm.
                    size="small"
                    removableSort
                    emptyMessage={emptyTemplate}
                    scrollable
                    // DataTable tự bỏ qua cú bấm trúng nút/ô nhập, nên nút thao tác trong
                    // dòng vẫn làm đúng việc của nó, không mở thêm hộp chi tiết.
                    // Riêng ô chọn, nút tròn, công tắc là div chứ không phải <input>, nên
                    // phải tự chặn — bấm "Camera chính" không được mở hộp chi tiết.
                    onRowClick={
                        moChiTiet
                            ? (e) => {
                                  const dich = e.originalEvent?.target as HTMLElement | null;
                                  if (dich?.closest?.('.p-checkbox, .p-radiobutton, .p-inputswitch, .p-image-preview-container, a, button')) return;
                                  moChiTiet(e.data as T);
                              }
                            : undefined
                    }
                    rowClassName={moChiTiet ? () => 'row-clickable' : undefined}
                >
                    {columns
                        .filter((col) => !col.detailOnly)
                        .map((col, i) => {
                            // Header cell của PrimeReact chỉ đọc headerClassName, không đọc className.
                            const an = col.hideBelow ? `col-hide-${col.hideBelow}` : undefined;
                            return (
                                <Column
                                    key={col.field ?? `col-${i}`}
                                    field={col.field}
                                    header={t(col.header)}
                                    sortable={col.sortable}
                                    style={col.style}
                                    className={[col.className, an].filter(Boolean).join(' ') || undefined}
                                    headerClassName={an}
                                    body={col.body ? col.body : undefined}
                                />
                            );
                        })}
                    {!anCotThoiGian && <Column field="created_at" header={t('Created At')} sortable style={{ width: '9rem' }} body={(rowData: T) => dateTimeTemplate((rowData as any).created_at)} />}
                    {!anCotThoiGian && <Column field="updated_at" header={t('Updated At')} sortable style={{ width: '9rem' }} body={(rowData: T) => dateTimeTemplate((rowData as any).updated_at)} />}
                    {/* Ghim bên phải. Bảng cuộn ngang được (trang Camera có cột URL rất
                    dài), mà nếu không ghim thì cột Sửa/Xoá bị đẩy ra ngoài màn hình —
                    người dùng phải cuộn ngang mới thao tác được từng dòng. */}
                    <Column header={t('Actions')} body={actionTemplate} frozen alignFrozen="right" className="cell-actions" bodyClassName="cell-actions" headerClassName="center-datatable-header cell-actions" />
                </DataTable>
            </div>
            <DTPaginator first={currentPage * rowsPerPage} rows={rowsPerPage} totalRecords={totalRecords} onPageChange={onPageChange} label={label} plural={plural} t={t} />
        </div>
    );
}

export type { ColumnConfig };
