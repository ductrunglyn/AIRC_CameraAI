// File: frontend/layout/components/pages/EntityPageTemplate.tsx
// This file serves as a template for creating entity management pages.
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Toast } from 'primereact/toast';
import { BlockUI } from 'primereact/blockui';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';

import { EntityTable } from '@/layout/components/pages/EntityTable';
import { SearchSection, SaveDialog } from '@/layout/components/pages/FormData';
import { SearchButtons } from '@/layout/components/pages/SearchButtons';
import AdvancedQueryPanel from '@/layout/components/pages/AdvancedQueryPanel';
import { DelDialog } from '@/layout/components/pages/DelDialog';
import { useCrud } from '@/layout/hooks/useCrud';
import { useQuyen } from '@/layout/hooks/useQuyen';
import { fetchForeignKeyDropdown } from '@/layout/hooks/useForeignKeyDropdown';

// Import types
import type { FieldConfig } from '@/layout/components/pages/FormData';
import type { ColumnConfig } from '@/layout/components/pages/EntityTable';

// KHÔNG import CSS chủ đề ở đây.
//
// app/layout.tsx nạp chủ đề bằng <link id="theme-css"> để nút đổi giao diện
// (AppConfig) hoán được href lúc chạy. Nhưng `import` trong component thì
// webpack gộp thẳng vào bundle — không gỡ ra được, và nó THẮNG vì nạp sau.
// Hậu quả: đổi chủ đề chỉ ăn một nửa, và chế độ tối không dùng được dù trong
// public/themes có sẵn 32 bộ, trong đó có lara-dark-indigo.
//
// Các CSS chung (primereact core, primeflex, primeicons, layout.scss) đã nạp
// một lần ở app/layout.tsx.

interface EntityPageTemplateProps<T extends { _id?: string }> {
    label: string;
    plural?: string;
    cols: ColumnConfig<T>[];
    fields: FieldConfig<T>[];
    endpoint: string;
    title: string;
    deleteIdentifier?: keyof T;
    foreignKeys?: {
        key: string;
        endpoint: string;
        displayField: string;
    }[];
    customActions?: {
        mode: 'replace' | 'add';
        buttons: ((rowData: T) => React.ReactNode)[];
    };
    addDialogExtras?: (ctx: {
        formData: Partial<T>;
        setFormData: React.Dispatch<React.SetStateAction<Partial<T>>>;
        isEditing: boolean; // false = Add, true = Edit
    }) => React.ReactNode;

    beforeSaveTransform?: (data: Partial<T>, isEditing: boolean) => Partial<T>;

    /** Goi ngay sau khi TAO MOI thanh cong, kem ban ghi vua tao.
     *  Dung de mo tiep mot buoc nua (vd. quay video khuon mat) thay vi bat
     *  nguoi dung tu tim lai dong vua them trong bang. */
    afterCreate?: (created: T) => void;

    /** Đặt cạnh nút "Thêm" ở đầu trang (vd. nút chuyển chế độ xem). */
    headerExtra?: React.ReactNode;

    /** Ẩn nút "Thêm" ở đầu trang. */
    noAdd?: boolean;

    /** Hàng đặt giữa đầu trang và khối lọc (vd. thẻ chọn danh sách). */
    toolbar?: React.ReactNode;

    /** Tham số lọc cố định luôn gửi kèm, ngoài các ô lọc người dùng gõ
     *  (vd. { group: 'staff' } để tách hai danh sách trên cùng một endpoint). */
    fixedKeywords?: Record<string, string>;

    /** Bỏ hai cột Được tạo / Cập nhật lúc khỏi bảng. */
    hideTimestamps?: boolean;

    /** Bảng gọn + hộp chi tiết dựng sẵn khi bấm dòng (xem EntityTable.compact). */
    compact?: boolean;
    detailTitle?: (row: T) => React.ReactNode;

    /** Bấm vào một dòng mở hộp chi tiết. Bảng chỉ giữ vài cột cơ bản cho khỏi
     *  cuộn ngang; mọi thông tin còn lại nằm ở đây. `ctx.edit`/`ctx.remove` đóng
     *  hộp rồi mở đúng hộp Sửa/Xoá của trang. */
    rowDetail?: {
        header?: (row: T) => React.ReactNode;
        body: (row: T) => React.ReactNode;
        footer?: (row: T, ctx: { edit: () => void; remove: () => void; close: () => void }) => React.ReactNode;
    };
}

function EntityPageTemplate<T extends { _id?: string }>({
    label,
    plural,
    cols,
    fields,
    endpoint,
    title,
    deleteIdentifier,
    foreignKeys,
    customActions,
    addDialogExtras,
    beforeSaveTransform,
    afterCreate,
    headerExtra,
    noAdd,
    toolbar,
    fixedKeywords,
    hideTimestamps,
    rowDetail,
    compact,
    detailTitle
}: EntityPageTemplateProps<T>) {
    const { t } = useTranslation();
    const { chiXem } = useQuyen();
    const toast = useRef<any>(null);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [searchKeywords, setSearchKeywords] = useState<Partial<T>>({});
    const [searchInputs, setSearchInputs] = useState<Partial<T>>({});
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [formData, setFormData] = useState<Partial<T>>({});
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    const [displayEditDialog, setDisplayEditDialog] = useState(false);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [toDelete, setToDelete] = useState<T | null>(null);

    const [isPanelOpen, setIsPanelOpen] = useState(false);
    const [isQueryRunning, setIsQueryRunning] = useState(false);
    const [sqlQuery, setSqlQuery] = useState<string | undefined>(undefined);

    // Khối lọc mở sẵn khi ít ô, thu gọn khi nhiều.
    //
    // Trang Camera có 9 ô lọc; để mở hết thì riêng khối lọc đã chiếm quá nửa màn
    // hình và đẩy bảng — thứ người ta vào trang để xem — xuống dưới tầm nhìn. Còn
    // trang chỉ có 2-3 ô thì thu gọn lại chỉ tổ bắt bấm thêm một lần vô ích.
    const [filtersOpen, setFiltersOpen] = useState<boolean>(fields.length <= 4);

    // Đếm số bộ lọc ĐANG áp dụng (không phải số ô đang gõ dở), để khi khối bị thu
    // gọn người dùng vẫn biết bảng đang bị lọc chứ không tưởng là mất dữ liệu.
    const activeFilterCount = Object.values(searchKeywords as Record<string, unknown>).filter((v) => v !== undefined && v !== null && v !== '').length;

    const handleSqlRun = (sql: string) => {
        setIsQueryRunning(true);
        setSqlQuery(sql);
    };

    const handleSqlCancel = () => {
        setIsQueryRunning(false);
        setSqlQuery(undefined);
    };

    const tableName = `${(plural ?? `${label}s`).toLowerCase().split(' ').join('_')}`;
    const fieldSuggestions: (keyof T | string)[] = [...cols.map((col) => col.field as keyof T), 'created_at' as keyof T, 'updated_at' as keyof T, tableName];

    const crudOptions = {
        endpoint: endpoint,
        toastRef: toast,
        successMessage: {
            read: `${t(plural || `${label}s`)} ${t('fetched successfully')}`,
            create: `${label} ${t('added successfully')}`,
            update: `${label} ${t('updated successfully')}`,
            delete: `${label} ${t('deleted successfully')}`
        },
        errorMessage: {
            read: `${t('Failed to fetch')} ${t(plural || `${label}s`)}`,
            create: `${t('Failed to add')} ${t(label)}`,
            update: `${t('Failed to update')} ${t(label)}`,
            delete: `${t('Failed to delete')} ${t(label)}`
        },
        foreignKeys: foreignKeys || [],
        page: currentPage + 1,
        limit: rowsPerPage,
        keywords: { ...searchKeywords, ...(fixedKeywords || {}) },
        sql: sqlQuery
    };
    const { data, loading, totalRecords, saveData, deleteData, saving, deleting } = useCrud<T>(crudOptions);

    // Hộp chi tiết giữ _id rồi tra lại trong `data`, nên sửa xong là hộp mở lại
    // thấy ngay dữ liệu mới; bản chụp chỉ dùng khi dòng đã rời trang hiện tại.
    const [detail, setDetail] = useState<T | null>(null);
    const detailRow = detail ? (data as T[]).find((r) => r._id === detail._id) ?? detail : null;
    const closeDetail = () => setDetail(null);

    const onPageChange = (event: { page: number; rows: number }) => {
        setCurrentPage(event.page);
        setRowsPerPage(event.rows);
    };

    const onSearch = () => {
        setCurrentPage(0);
        setSearchKeywords({ ...searchInputs });
    };

    const getAll = () => {
        setSortField(undefined);
        setSortOrder(undefined);
        setSqlQuery(undefined);
        setCurrentPage(0);
        setSearchInputs({});
        setSearchKeywords({});
    };

    const openEditDialog = (item?: T) => {
        if (item) {
            setIsEditing(true);
            setFormData({ ...item });
        } else {
            setIsEditing(false);
            setFormData({});
        }
        setDisplayEditDialog(true);
    };

    const hideEditDialog = () => {
        setDisplayEditDialog(false);
        setFormData({});
    };

    const openDeleteDialog = (item: T) => {
        setToDelete(item);
        setDisplayDeleteDialog(true);
    };

    const hideDeleteDialog = () => {
        setDisplayDeleteDialog(false);
        setToDelete(null);
    };

    const handleSave = async () => {
        const payload = beforeSaveTransform ? beforeSaveTransform(formData, isEditing) : formData;

        // hideEditDialog() dat lai isEditing nen phai ghi nho truoc khi goi.
        const wasEditing = isEditing;
        const result: any = await saveData(payload);
        if (result) {
            hideEditDialog();
            if (!wasEditing && result?.data) afterCreate?.(result.data as T);
        }
        setFormData({});
    };

    const handleDelete = async () => {
        const success = await deleteData(toDelete?._id || '');
        if (success) {
            hideDeleteDialog();
        }
        setToDelete(null);
    };

    const openAdvancedQueryPanel = () => {
        setIsPanelOpen(true);
    };

    const advancedQueryBlockTemplate = () => {
        return (
            <Button label={t('Advanced Query Running')} icon="pi pi-cog pi-spin" onClick={() => handleSqlCancel()} outlined className="bg-white p-button">
                <i className="ml-2 pi pi-times" />
            </Button>
        );
    };

    useEffect(() => {
        // once the query has kicked off and `loading` goes false, clear the flag
        if (!sqlQuery && !loading) {
            setIsQueryRunning(false);
        }
    }, [sqlQuery, loading]);

    const queryClient = useQueryClient();
    useEffect(() => {
        // Prefetch foreign key dropdowns
        if (!foreignKeys || foreignKeys.length === 0) return;
        foreignKeys.forEach(({ endpoint, displayField }) => {
            queryClient.prefetchQuery({
                queryKey: [endpoint, displayField, 'dropdown'],
                queryFn: () => fetchForeignKeyDropdown(endpoint, displayField),
                staleTime: 10 * 60 * 1000
            });
        });
    }, [foreignKeys, queryClient]);

    return (
        <div className="main-layout">
            <Toast ref={toast} />

            {/* Đầu trang: tên trang + số bản ghi bên trái, hành động chính bên phải.
                Nút "Thêm" trước đây nằm lẫn trong hàng nút của khối lọc, nên hành
                động quan trọng nhất của trang bị chôn giữa các nút lọc. */}
            <div className="page-head">
                <div>
                    <h1 className="page-head-title">{t(title)}</h1>
                    {!loading && <div className="page-head-count">{`${totalRecords} ${t(plural || `${label}s`)}`}</div>}
                </div>
                <div className="flex align-items-center gap-2 flex-wrap">
                    {headerExtra}
                    {!noAdd && !chiXem && <Button label={`${t('Add')} ${t(label)}`} icon="pi pi-plus" onClick={() => openEditDialog()} />}
                </div>
            </div>

            {toolbar}

            {/* Khối lọc */}
            <div className={`filter-card${filtersOpen ? ' is-open' : ''}`}>
                <div
                    className="filter-card-head"
                    onClick={() => setFiltersOpen((v) => !v)}
                    role="button"
                    tabIndex={0}
                    aria-expanded={filtersOpen}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setFiltersOpen((v) => !v);
                        }
                    }}
                >
                    <span className="filter-card-title">
                        <i className="pi pi-filter" />
                        {t('Filters')}
                        {activeFilterCount > 0 && <span className="filter-badge">{activeFilterCount}</span>}
                    </span>
                    <i className="pi pi-chevron-down text-sm filter-card-chevron" aria-hidden="true" />
                </div>

                {/* Luôn dựng phần thân để mở/đóng trượt được (xem .filter-card-collapse
                    trong _identity.scss). Khi đóng thì `inert`: không Tab vào được, trình
                    đọc màn hình bỏ qua — giống như trước kia lúc phần này chưa có trong DOM.
                    React 18 chưa biết thuộc tính inert nên phải truyền chuỗi rỗng. */}
                <div className="filter-card-collapse" {...(filtersOpen ? {} : ({ inert: '' } as Record<string, string>))}>
                    <div className="filter-card-inner">
                        <div className="filter-card-body">
                            <BlockUI blocked={isQueryRunning} autoZIndex={false} baseZIndex={0} template={advancedQueryBlockTemplate}>
                                <SearchSection
                                    label={label}
                                    endpoint={endpoint}
                                    searchConfig={fields}
                                    localData={data}
                                    searchKeywords={searchKeywords}
                                    setSearchKeywords={setSearchKeywords}
                                    searchInputs={searchInputs}
                                    setSearchInputs={setSearchInputs}
                                    onSearch={onSearch}
                                    t={t}
                                />
                            </BlockUI>
                        </div>
                        <div className="filter-card-foot">
                            <SearchButtons noAdd label={label} openEditDialog={openEditDialog} getAll={getAll} onSearch={onSearch} openAdvancedQueryPanel={openAdvancedQueryPanel} t={t} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Data Table */}
            <EntityTable<T>
                data={data}
                loading={loading}
                columns={cols}
                totalRecords={totalRecords}
                emptyMessage={t('No Data found')}
                dataKey="_id"
                sortField={sortField}
                sortOrder={sortOrder}
                onSort={(e) => {
                    setSortField(e.sortField);
                    setSortOrder(e.sortOrder);
                }}
                onPageChange={onPageChange}
                rowsPerPage={rowsPerPage}
                // Trang tính TỪ 0, đúng như EntityTable chờ. Trước 2/10/2026 truyền
                // `currentPage + 1`: thanh phân trang hiện sẵn trang 2, nút "›" bị
                // khoá ngay từ đầu, và bản ghi thứ 11 trở đi coi như biến mất.
                currentPage={currentPage}
                onEdit={openEditDialog}
                onDelete={openDeleteDialog}
                label={label}
                plural={plural}
                t={t}
                customActions={customActions}
                hideTimestamps={hideTimestamps}
                compact={compact}
                detailTitle={detailTitle}
                onRowClick={rowDetail ? (row) => setDetail(row) : undefined}
            />

            {rowDetail && (
                <Dialog
                    visible={!!detailRow}
                    onHide={closeDetail}
                    header={detailRow && rowDetail.header ? rowDetail.header(detailRow) : t('Details')}
                    footer={
                        detailRow && rowDetail.footer
                            ? rowDetail.footer(detailRow, {
                                  close: closeDetail,
                                  edit: () => {
                                      closeDetail();
                                      openEditDialog(detailRow);
                                  },
                                  remove: () => {
                                      closeDetail();
                                      openDeleteDialog(detailRow);
                                  }
                              })
                            : undefined
                    }
                    style={{ width: '44rem' }}
                    breakpoints={{ '768px': '95vw' }}
                    modal
                    dismissableMask
                    draggable={false}
                    resizable={false}
                >
                    {detailRow && rowDetail.body(detailRow)}
                </Dialog>
            )}
            {/* Dialogs */}
            <SaveDialog<T>
                label={label}
                saveConfig={fields}
                isEditing={isEditing}
                formData={formData}
                setFormData={setFormData}
                saveFunction={handleSave}
                displayEditDialog={displayEditDialog}
                hideEditDialog={hideEditDialog}
                t={t}
                saving={saving}
                extraTopSlot={addDialogExtras ? addDialogExtras({ formData, setFormData, isEditing }) : null}
            />

            <DelDialog<T> label={label} display={displayDeleteDialog} toDelete={toDelete} identifier={deleteIdentifier} onCancel={hideDeleteDialog} onDelete={handleDelete} t={t} deleting={deleting} />
            <AdvancedQueryPanel
                name={tableName}
                isOpen={isPanelOpen}
                onClose={() => setIsPanelOpen(false)}
                onRun={handleSqlRun}
                onCancel={handleSqlCancel}
                fieldSuggestions={fieldSuggestions as string[]}
                result={isQueryRunning ? data : null}
                loading={loading}
                t={t}
            />
        </div>
    );
}

export default EntityPageTemplate;
