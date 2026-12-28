'use client';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import axios from 'axios';
import { DataTable, DataTableExpandedRows } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { SelectButton } from 'primereact/selectbutton';
import { Image } from 'primereact/image';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { ConfirmPopup, confirmPopup } from 'primereact/confirmpopup';
import { format } from 'date-fns';
import { vi as viLocale } from 'date-fns/locale';
import { Calendar } from 'primereact/calendar';
import { DTPaginator } from '@/layout/components/pages/DTPaginator';
import { useForeignKeyDropdown } from '@/layout/hooks/useForeignKeyDropdown';
import { PersonAppearance, formatDuration, doiNhanNguoiLa, TheHanhVi, NutXemVideo, XemVideoDialog } from './shared';
import { hienTen } from '@/modules/people/tenNguoi';
import { useQuyen } from '@/layout/hooks/useQuyen';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

/** Một NGƯỜI trong lịch sử: người quen theo hồ sơ, người lạ theo nhãn khuôn mặt.
 *  Hình dạng do PersonAppearanceService.listPersonGroups trả về. */
interface PersonGroup {
    _id: string; // "<người>|<ngày>": "p:<person_id>" | "s:Stranger 12" | "u:", rồi "|YYYY-MM-DD"
    kind: 'known' | 'stranger' | 'unlabeled';
    day: string; // YYYY-MM-DD theo giờ Việt Nam
    display_name: string | null;
    person_code: string | null;
    position_display: string;
    count: number;
    first_seen: string | null;
    last_seen: string | null;
    total_seconds: number;
    faces: string[];
    face_count: number;
    cameras: { camera_code?: string | null; camera_name?: string | null; location_name?: string | null }[];
    behaviors: { behavior_name: string; level: number }[];
}

interface DaySummary {
    day: string;
    people: number;
    appearances: number;
}

interface Filters {
    day?: string; // YYYY-MM-DD
    person_id?: string;
    video_id?: string;
    kind?: '' | 'known' | 'stranger';
}

const ngayGio = (raw: string | null | undefined) => {
    if (!raw) return null;
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d;
};

/** Mỗi người một dòng CHO MỖI NGÀY, xếp dưới tiêu đề ngày; bấm vào dòng để mở
 *  danh sách từng lượt của người đó trong ngày đó.
 *
 *  Theo ngày chứ không gộp mọi ngày (người dùng yêu cầu 1/10/2026): gộp nhiều ngày
 *  thì một người đến ba hôm chỉ còn một dòng, mất chuyện họ đã đến hôm nào. Nhãn
 *  người lạ vẫn giữ nguyên giữa các ngày, nên "Người lạ 14" hôm qua và hôm nay là
 *  cùng một người.
 *
 *  Trước đây mỗi LƯỢT là một dòng: một nhân viên trực gian hàng đứng trước camera
 *  cả ngày chiếm 211 dòng, xen giữa là vài chục "người lạ" khác nhau mà thực ra là
 *  cùng một người (nhãn người lạ chỉ sống 15 phút). Nay máy AI giữ nhãn người lạ
 *  theo khuôn mặt lâu dài và tự gộp các nhãn trùng người; trang này gom theo nhãn
 *  đó. */
export default function GroupedView({ cheDo }: { cheDo: React.ReactNode }) {
    const { t, i18n } = useTranslation();
    const laTiengViet = (i18n.language || '').startsWith('vi');
    const toast = useRef<Toast>(null);
    const [page, setPage] = useState(0);
    const [rows, setRows] = useState(10);
    const [nhap, setNhap] = useState<Filters>({ kind: '' });
    const [loc, setLoc] = useState<Filters>({ kind: '' });
    const [moRong, setMoRong] = useState<DataTableExpandedRows>({});
    const [dangXem, setDangXem] = useState<PersonAppearance | null>(null);
    const [filtersOpen, setFiltersOpen] = useState(true);

    const { data: people } = useForeignKeyDropdown('people', 'person_display');

    const { data, isLoading, isFetching } = useQuery({
        queryKey: ['person-appearances', 'groups', page, rows, loc],
        queryFn: async () => {
            const params: Record<string, any> = { page: page + 1, limit: rows };
            Object.entries(loc).forEach(([k, v]) => v && (params[k] = v));
            const res = await axios.get(`${API}/person-appearances/groups`, { params });
            return { groups: res.data.data as PersonGroup[], total: res.data.total as number, days: (res.data.days ?? []) as DaySummary[] };
        },
        placeholderData: keepPreviousData,
        // Lịch sử thay đổi theo từng đoạn video tải lên (5 phút) — làm mới định kỳ
        // để người đứng xem không phải tự tải lại trang.
        refetchInterval: 60_000
    });
    const groups = data?.groups ?? [];
    const total = data?.total ?? 0;
    const tomTatNgay = new Map((data?.days ?? []).map((d) => [d.day, d]));

    const apDung = () => {
        setPage(0);
        setMoRong({});
        setLoc({ ...nhap });
    };
    const xoaLoc = () => {
        setPage(0);
        setMoRong({});
        setNhap({ kind: '' });
        setLoc({ kind: '' });
    };
    const soLoc = Object.values(loc).filter(Boolean).length;

    const batTat = (g: PersonGroup) =>
        setMoRong((cu) => {
            const moi = { ...cu };
            if (moi[g._id]) delete moi[g._id];
            else moi[g._id] = true;
            return moi;
        });

    const tenNhom = (g: PersonGroup) => (g.kind === 'known' ? hienTen(g.display_name, t) || t('Unknown') : g.kind === 'stranger' ? doiNhanNguoiLa(g.display_name, t) : t('Unidentified (no face image)'));

    // ---- cột -----------------------------------------------------------------

    const cotMat = (g: PersonGroup) => {
        if (!g.faces.length) {
            return (
                <div className="surface-200 border-circle flex align-items-center justify-content-center" style={{ width: 44, height: 44 }}>
                    <i className="pi pi-user text-500" />
                </div>
            );
        }
        // Vài khuôn mặt GẦN NHẤT xếp chồng lên nhau: đủ để nhận ra người, và
        // thấy luôn các góc mặt khác nhau đã được gom về một người.
        const du = g.face_count - Math.min(3, g.faces.length);
        return (
            <div className="flex align-items-center" onClick={(e) => e.stopPropagation()}>
                {g.faces.slice(0, 3).map((url, i) => (
                    <Image
                        key={url}
                        // Bảng hẹp (điện thoại) chỉ giữ khuôn mặt đầu tiên.
                        className={i ? 'hide-below-sm' : undefined}
                        src={url}
                        alt={tenNhom(g) ?? ''}
                        preview
                        imageStyle={{
                            width: 44,
                            height: 44,
                            objectFit: 'cover',
                            borderRadius: '50%',
                            border: '2px solid var(--surface-card)',
                            boxShadow: '0 0 0 1px var(--surface-border)',
                            marginLeft: i ? -14 : 0,
                            position: 'relative',
                            zIndex: 3 - i
                        }}
                    />
                ))}
                {du > 0 && <span className="text-500 text-xs ml-1">+{du}</span>}
            </div>
        );
    };

    // Bảng gọn (26/10/2026): chức vụ thôi là một cột riêng, đi kèm ngay dưới tên
    // cùng mã nhân sự.
    const cotNguoi = (g: PersonGroup) => {
        const d = g.position_display || '';
        const chucVu = d.includes(' - ') ? d.split(' - ')[1] : d;
        const phu = [g.kind === 'known' ? g.person_code : null, chucVu && chucVu !== 'Unknown' ? chucVu : null].filter(Boolean).join(' · ');
        return (
            <div className="flex flex-column gap-1">
                <span className={g.kind === 'known' ? 'text-900 font-medium' : 'text-600 font-italic'}>{tenNhom(g)}</span>
                {phu && <span className="text-500 text-sm">{phu}</span>}
            </div>
        );
    };

    /** Khoảng giờ có mặt trong ngày: "08:12 – 16:03". Ngày đã nằm ở dòng tiêu đề. */
    const cotKhungGio = (g: PersonGroup) => {
        const cuoi = ngayGio(g.last_seen);
        const dau = ngayGio(g.first_seen);
        if (!cuoi) return <span className="text-400">--</span>;
        return (
            <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                <span className="text-900">
                    {dau && format(dau, 'HH:mm') !== format(cuoi, 'HH:mm') ? `${format(dau, 'HH:mm')} – ` : ''}
                    {format(cuoi, 'HH:mm')}
                </span>
                {/* Cột Số lượt và Tổng thời gian ẩn khi bảng hẹp thì hai số đó theo xuống đây. */}
                <div className="show-below-md text-500 text-sm">
                    {g.count} {t(g.count === 1 ? 'time' : 'times')} · {formatDuration(g.total_seconds * 1000, t)}
                </div>
            </div>
        );
    };

    /** Dòng tiêu đề của một ngày: "Thứ Tư, 01/10/2026 · 12 người · 79 lượt". */
    const tieuDeNgay = (g: PersonGroup) => {
        const d = new Date(`${g.day}T00:00:00`);
        const tt = tomTatNgay.get(g.day);
        const thu = isNaN(d.getTime()) ? g.day : format(d, 'EEEE, dd/MM/yyyy', laTiengViet ? { locale: viLocale } : undefined);
        return (
            <div className="flex align-items-center gap-2 py-1">
                <i className="pi pi-calendar text-primary" />
                <span className="font-semibold text-900" style={{ textTransform: 'capitalize' }}>
                    {thu}
                </span>
                {tt && (
                    <span className="text-500 text-sm">
                        · {tt.people} {t('people')} · {tt.appearances} {t(tt.appearances === 1 ? 'time' : 'times')}
                    </span>
                )}
            </div>
        );
    };

    const cotSoLuot = (g: PersonGroup) => (
        <span className="font-medium" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {g.count} <span className="text-500 font-normal">{t(g.count === 1 ? 'time' : 'times')}</span>
        </span>
    );

    const cotCamera = (g: PersonGroup) =>
        g.cameras.length ? (
            <div className="flex flex-wrap gap-1">
                {g.cameras.map((c, i) => (
                    <Tag key={i} value={c.camera_code ?? '?'} severity="info" title={[c.camera_name, c.location_name].filter(Boolean).join(' · ')} style={{ background: 'var(--surface-200)', color: 'var(--text-color)' }} />
                ))}
            </div>
        ) : (
            <span className="text-400">--</span>
        );

    return (
        <div className="main-layout">
            <Toast ref={toast} />
            <ConfirmPopup />
            <XemVideoDialog row={dangXem} onHide={() => setDangXem(null)} />

            <div className="page-head">
                <div>
                    <h1 className="page-head-title">{t('Person Appearances')}</h1>
                    {!isLoading && <div className="page-head-count">{`${total} ${t('rows (one per person per day)')}`}</div>}
                </div>
                {cheDo}
            </div>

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
                        {soLoc > 0 && <span className="filter-badge">{soLoc}</span>}
                    </span>
                    <i className="pi pi-chevron-down text-sm filter-card-chevron" aria-hidden="true" />
                </div>
                <div className="filter-card-collapse" {...(filtersOpen ? {} : ({ inert: '' } as Record<string, string>))}>
                    <div className="filter-card-inner">
                        <div className="filter-card-body">
                            <div className="grid formgrid p-fluid">
                                <div className="field col-12 md:col-3">
                                    <label className="text-sm">{t('Date')}</label>
                                    <Calendar
                                        value={nhap.day ? new Date(`${nhap.day}T00:00:00`) : null}
                                        onChange={(e) => setNhap((f) => ({ ...f, day: e.value ? format(e.value as Date, 'yyyy-MM-dd') : undefined }))}
                                        dateFormat="dd/mm/yy"
                                        showIcon
                                        showButtonBar
                                        maxDate={new Date()}
                                        placeholder="dd/mm/yyyy"
                                    />
                                </div>
                                <div className="field col-12 md:col-3">
                                    <label className="text-sm">{t('Person')}</label>
                                    <Dropdown value={nhap.person_id ?? null} options={people?.options ?? []} onChange={(e) => setNhap((f) => ({ ...f, person_id: e.value ?? undefined }))} filter showClear placeholder={t('Person')} />
                                </div>
                                <div className="field col-12 md:col-3">
                                    <label className="text-sm">{t('Video Code')}</label>
                                    <InputText value={nhap.video_id ?? ''} onChange={(e) => setNhap((f) => ({ ...f, video_id: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && apDung()} placeholder="VID-…" />
                                </div>
                                <div className="field col-12 md:col-3">
                                    <label className="text-sm">{t('Type')}</label>
                                    <SelectButton
                                        value={nhap.kind ?? ''}
                                        onChange={(e) => setNhap((f) => ({ ...f, kind: e.value ?? '' }))}
                                        options={[
                                            { label: t('All'), value: '' },
                                            { label: t('Known'), value: 'known' },
                                            { label: t('Strangers'), value: 'stranger' }
                                        ]}
                                        allowEmpty={false}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="filter-card-foot">
                            <Button label={t('Clear Filters')} icon="pi pi-filter-slash" onClick={xoaLoc} text severity="secondary" />
                            <Button label={t('Apply')} icon="pi pi-search" onClick={apDung} />
                        </div>
                    </div>
                </div>
            </div>

            <div className="filter-card">
                <div className="entity-table-wrap">
                    <DataTable
                        value={groups}
                        dataKey="_id"
                        loading={isLoading || (isFetching && !groups.length)}
                        expandedRows={moRong}
                        onRowToggle={(e) => setMoRong(e.data as DataTableExpandedRows)}
                        onRowClick={(e) => batTat(e.data as PersonGroup)}
                        rowExpansionTemplate={(g: PersonGroup) => <ChiTietNhom nhom={g} loc={loc} onXem={setDangXem} toast={toast} />}
                        rowClassName={() => 'cursor-pointer'}
                        rowGroupMode="subheader"
                        groupRowsBy="day"
                        rowGroupHeaderTemplate={tieuDeNgay}
                        size="small"
                        scrollable
                        emptyMessage={t('No Data found')}
                    >
                        {/* Bảng gọn (26/10/2026): cột phụ tự ẩn dần khi bảng hẹp (lớp
                        col-hide-*, _identity.scss) thay vì bắt cuộn ngang; bấm vào dòng
                        mở danh sách từng lượt với camera, hành vi, video. */}
                        <Column expander style={{ width: '3rem' }} />
                        <Column header={t('Faces')} body={cotMat} style={{ width: '7.5rem' }} />
                        <Column header={t('Person')} body={cotNguoi} />
                        <Column header={t('Times seen')} body={cotSoLuot} style={{ width: '6.5rem' }} className="col-hide-md" headerClassName="col-hide-md" />
                        <Column header={t('Time')} body={cotKhungGio} style={{ width: '8.5rem' }} />
                        <Column
                            header={t('Total time')}
                            body={(g: PersonGroup) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDuration(g.total_seconds * 1000, t)}</span>}
                            style={{ width: '7.5rem' }}
                            className="col-hide-md"
                            headerClassName="col-hide-md"
                        />
                        <Column header={t('Cameras')} body={cotCamera} className="col-hide-lg" headerClassName="col-hide-lg" />
                        {/* Phân tích hành vi đã khoá từ 30/11/2026 nên cột này gần như luôn
                            "--". Chỉ hiện khi trang đang xem thật sự có dữ liệu hành vi (dữ
                            liệu cũ trước ngày khoá). */}
                        {groups.some((g) => g.behaviors?.length) && <Column header={t('Behaviors')} body={(g: PersonGroup) => <TheHanhVi list={g.behaviors} />} className="col-hide-sm" headerClassName="col-hide-sm" />}
                    </DataTable>
                </div>
                <DTPaginator
                    first={page * rows}
                    rows={rows}
                    totalRecords={total}
                    onPageChange={(e) => {
                        setPage(e.page);
                        setRows(e.rows);
                        setMoRong({});
                    }}
                    label="person"
                    plural="people"
                    t={t}
                />
            </div>
        </div>
    );
}

/** Danh sách từng lượt của MỘT người, mở ra dưới dòng của người đó. */
function ChiTietNhom({ nhom, loc, onXem, toast }: { nhom: PersonGroup; loc: Filters; onXem: (row: PersonAppearance) => void; toast: React.RefObject<Toast> }) {
    const { t } = useTranslation();
    const { chiXem } = useQuyen();
    const qc = useQueryClient();
    const [page, setPage] = useState(0);
    const [rows, setRows] = useState(10);

    const { data, isLoading } = useQuery({
        queryKey: ['person-appearances', 'group-rows', nhom._id, page, rows, loc.video_id ?? ''],
        queryFn: async () => {
            const params: Record<string, any> = { group: nhom._id, page: page + 1, limit: rows };
            if (loc.video_id) params.video_id = loc.video_id;
            const res = await axios.get(`${API}/person-appearances`, { params });
            return { rows: res.data.data as PersonAppearance[], total: res.data.total as number };
        },
        placeholderData: keepPreviousData
    });

    const xoa = (e: React.MouseEvent, row: PersonAppearance) => {
        e.stopPropagation();
        confirmPopup({
            target: e.currentTarget as HTMLElement,
            message: t('Delete this appearance?'),
            icon: 'pi pi-exclamation-triangle',
            acceptClassName: 'p-button-danger',
            acceptLabel: t('Yes'),
            rejectLabel: t('No'),
            accept: async () => {
                try {
                    await axios.delete(`${API}/person-appearances/${row._id}`);
                    toast.current?.show({ severity: 'success', summary: t('Person Appearance'), detail: t('Deleted'), life: 2500 });
                    qc.invalidateQueries({ queryKey: ['person-appearances'] });
                } catch {
                    toast.current?.show({ severity: 'error', summary: t('Person Appearance'), detail: t('Failed to delete'), life: 4000 });
                }
            }
        });
    };

    const ds = data?.rows ?? [];
    const tong = data?.total ?? 0;

    return (
        <div className="px-3 py-2" style={{ background: 'var(--surface-ground)' }} onClick={(e) => e.stopPropagation()}>
            <div className="entity-table-wrap">
                <DataTable value={ds} dataKey="_id" loading={isLoading} size="small" emptyMessage={t('No Data found')}>
                    <Column
                        header={t('Faces')}
                        style={{ width: '5rem' }}
                        body={(r: PersonAppearance) => {
                            const url = r.face_image_urls?.[0];
                            if (url) return <Image src={url} alt="" preview imageStyle={{ width: 36, height: 36, objectFit: 'cover', borderRadius: '50%' }} />;
                            if (r.capture_image_url) return <Image src={r.capture_image_url} alt="" preview imageStyle={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 6, opacity: 0.55 }} />;
                            return <i className="pi pi-user text-400" />;
                        }}
                    />
                    <Column
                        header={t('Start Time')}
                        style={{ minWidth: '10rem' }}
                        body={(r: PersonAppearance) => {
                            const d = ngayGio(r.appearances?.start_time);
                            // Ngày đã nằm ở dòng tiêu đề của nhóm.
                            return d ? <span style={{ fontVariantNumeric: 'tabular-nums' }}>{format(d, 'HH:mm:ss')}</span> : <span className="text-400">--</span>;
                        }}
                    />
                    <Column
                        header={t('Duration')}
                        style={{ minWidth: '7rem' }}
                        className="col-hide-md"
                        headerClassName="col-hide-md"
                        body={(r: PersonAppearance) => {
                            const s = ngayGio(r.appearances?.start_time);
                            const e = ngayGio(r.appearances?.end_time);
                            return s && e ? <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDuration(e.getTime() - s.getTime(), t)}</span> : <span className="text-400">--</span>;
                        }}
                    />
                    <Column
                        header={t('Camera')}
                        style={{ minWidth: '9rem' }}
                        className="col-hide-sm"
                        headerClassName="col-hide-sm"
                        body={(r: PersonAppearance) =>
                            r.camera?.camera_code ? (
                                <span>
                                    {r.camera.camera_code}
                                    {r.camera.location_name && <span className="text-500 text-sm"> · {r.camera.location_name}</span>}
                                </span>
                            ) : (
                                <span className="text-400">--</span>
                            )
                        }
                    />
                    {ds.some((r: PersonAppearance) => r.appearances?.behaviors?.length) && <Column header={t('Behaviors')} style={{ minWidth: '9rem' }} body={(r: PersonAppearance) => <TheHanhVi list={r.appearances?.behaviors} />} />}
                    <Column
                        header={t('Actions')}
                        style={{ width: '7rem' }}
                        body={(r: PersonAppearance) => (
                            <div className="flex align-items-center gap-1">
                                <NutXemVideo row={r} onXem={onXem} />
                                {!chiXem && <Button icon="pi pi-trash" rounded text severity="danger" tooltip={t('Delete')} tooltipOptions={{ position: 'top' }} onClick={(e) => xoa(e, r)} />}
                            </div>
                        )}
                    />
                </DataTable>
            </div>
            {tong > rows && (
                <DTPaginator
                    first={page * rows}
                    rows={rows}
                    totalRecords={tong}
                    onPageChange={(e) => {
                        setPage(e.page);
                        setRows(e.rows);
                    }}
                    label="Person Appearance"
                    t={t}
                />
            )}
        </div>
    );
}
