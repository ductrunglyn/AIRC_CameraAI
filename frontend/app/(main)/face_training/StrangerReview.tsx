'use client';

/**
 * Tab "Người lạ" của trang Huấn luyện khuôn mặt (2/10/2026).
 *
 * Người lạ quen mặt (camera gắn mã tạm "Người lạ 14") -> quản trị viên xem ảnh mẫu
 * và video -> chọn một trong:
 *   · Thêm làm "Người cũ N"  — không cần nhập gì, số thứ tự tự tăng
 *   · Thêm làm nhân sự       — nhập họ tên, giới tính, ngày sinh…
 *   · Để chờ                 — đợi thêm dữ liệu
 *   · Xoá                    — xoá hẳn người lạ và mọi lượt xuất hiện của họ
 *                              (10/11/2026, thay cho "Từ chối")
 * Thêm vào nhận diện thì máy chủ huấn luyện vào CÙNG kho khuôn mặt với nhân sự, đổi
 * tên toàn bộ lịch sử, rồi nhận diện lại các người lạ khác (ai trùng thì gom về).
 *
 * Không có gì tự động đưa người lạ vào huấn luyện — chỉ khi bấm ở đây.
 */

import axios from 'axios';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Dialog } from 'primereact/dialog';
import { Message } from 'primereact/message';
import { SelectButton } from 'primereact/selectbutton';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { confirmDialog } from 'primereact/confirmdialog';
import { useTranslation } from 'react-i18next';
import { ForeignKeySelect } from '@/layout/components/pages/fields/ForeignKeySelect';
import { hienTen } from '@/modules/people/tenNguoi';
import { NutXemVideo, XemVideoDialog, PersonAppearance } from '../person_appearances/shared';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;
const TOI_THIEU = 6;

type TrangThai = 'collecting' | 'pending' | 'held' | 'rejected' | 'promoted';

interface HoSoNguoiLa {
    label: string;
    status: TrangThai;
    appearances: number;
    first_seen: string | null;
    last_seen: string | null;
    cameras: string[];
    avatar: string | null;
    samples: string[];
    good_count: number;
    total_crops: number;
    evaluated: boolean;
    rejected_reasons: Record<string, number>;
    promoted_name?: string;
    promoted_kind?: string;
}

const TRANG_THAI: Record<TrangThai, { ten: string; severity: 'danger' | 'warning' | 'info' | 'success' | undefined; muted?: boolean }> = {
    pending: { ten: 'Chờ duyệt', severity: 'danger' },
    held: { ten: 'Để chờ', severity: 'warning' },
    collecting: { ten: 'Đang thu thập', severity: undefined, muted: true },
    rejected: { ten: 'Đã từ chối', severity: undefined, muted: true },
    promoted: { ten: 'Đã thêm vào nhận diện', severity: 'success' }
};

const LOC = [
    { label: 'Cần xử lý', value: 'can' },
    { label: 'Đang thu thập', value: 'collecting' },
    { label: 'Đã thêm', value: 'promoted' },
    { label: 'Tất cả', value: 'all' }
];

/** Như trang Nhân sự: tên lưu không dấu, viết hoa chữ đầu — tên còn là nhãn trong
 *  kho khuôn mặt và được vẽ lên khung hình (cv2 không vẽ được chữ có dấu). */
const chuanTen = (s: string) =>
    s
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

const ngay = (s?: string | null) => (s ? format(new Date(s), 'dd/MM/yyyy HH:mm') : '—');

export default function StrangerReview({ onDone }: { onDone?: () => void }) {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const toast = useRef<Toast>(null);
    const [loc, setLoc] = useState('can');
    const [xem, setXem] = useState<HoSoNguoiLa | null>(null);
    const [nhapTin, setNhapTin] = useState<HoSoNguoiLa | null>(null);
    const [dangXemVideo, setDangXemVideo] = useState<PersonAppearance | null>(null);
    // Thông tin đã nhập ở hộp "Thêm làm nhân sự", giữ lại theo từng người lạ: hộp
    // đóng NGAY khi bấm (huấn luyện chạy nền ~10 giây); lỗi (vd. trùng tên) thì mở
    // lại hộp với đúng những gì đã nhập, không bắt nhập lại từ đầu.
    const [banNhap, setBanNhap] = useState<Record<string, any>>({});

    const { data: rows, isLoading } = useQuery<HoSoNguoiLa[]>({
        queryKey: ['face', 'strangers'],
        queryFn: async () => (await axios.get(`${API}/face/strangers`)).data.data,
        staleTime: 0,
        refetchOnMount: 'always'
    });

    // Rà soát lịch sử bằng video: tiến độ (tự hỏi lại mỗi 3 giây khi đang chạy).
    const { data: raSoat } = useQuery<any>({
        queryKey: ['face', 'strangers', 'audit'],
        queryFn: async () => (await axios.get(`${API}/face/strangers/audit`)).data.data,
        refetchInterval: (q) => ((q.state.data as any)?.running ? 3000 : 30000)
    });
    const batDauRaSoat = useMutation({
        mutationFn: async () => (await axios.post(`${API}/face/strangers/audit`)).data.data,
        onSuccess: () => qc.invalidateQueries({ queryKey: ['face', 'strangers', 'audit'] })
    });
    // Rà xong thì nạp lại bảng, lịch sử và danh sách video (tên đã đổi).
    const dangRa = !!raSoat?.running;
    const dangRaTruoc = useRef(false);
    useEffect(() => {
        if (dangRaTruoc.current && !dangRa) lamMoiDuLieu();
        dangRaTruoc.current = dangRa;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dangRa]);

    const dem = useMemo(() => {
        const c: Record<string, number> = {};
        (rows ?? []).forEach((r) => (c[r.status] = (c[r.status] ?? 0) + 1));
        return c;
    }, [rows]);

    const hien = useMemo(
        () => (rows ?? []).filter((r) => (loc === 'all' ? true : loc === 'can' ? r.status === 'pending' || r.status === 'held' : r.status === loc)),
        [rows, loc]
    );

    const bao = (severity: 'success' | 'error' | 'info', summary: string, detail?: string) => toast.current?.show({ severity, summary, detail, life: 8000 });
    function lamMoiDuLieu() {
        qc.invalidateQueries({ queryKey: ['face'] });
        qc.invalidateQueries({ queryKey: ['person-appearances'] });
        qc.invalidateQueries({ queryKey: ['videos'] });
        onDone?.();
    }

    const lamMoi = useMutation({
        mutationFn: async () => (await axios.post(`${API}/face/strangers/refresh`)).data.data,
        onSuccess: (d) => {
            bao('success', 'Đã cập nhật', d.evaluated ? `Chấm ảnh mới cho ${d.evaluated} người lạ.` : 'Không có ảnh mới.');
            qc.invalidateQueries({ queryKey: ['face', 'strangers'] });
        },
        onError: (e: any) => bao('error', 'Không cập nhật được', e?.response?.data?.message || e?.message)
    });

    const doiTrangThai = useMutation({
        mutationFn: async ({ label, status }: { label: string; status: string }) =>
            (await axios.post(`${API}/face/strangers/${encodeURIComponent(label)}/status`, { status })).data.data,
        onSuccess: (d) => {
            bao('success', `${hienTen(d.label, t)}: ${TRANG_THAI[d.status as TrangThai]?.ten ?? d.status}`);
            setXem(null);
            qc.invalidateQueries({ queryKey: ['face', 'strangers'] });
        },
        onError: (e: any) => bao('error', 'Không đổi được trạng thái', e?.response?.data?.message || e?.message)
    });

    const themVao = useMutation({
        mutationFn: async ({ label, mode, person }: { label: string; mode: 'returning' | 'person'; person?: any; hoSo: HoSoNguoiLa }) =>
            (await axios.post(`${API}/face/strangers/${encodeURIComponent(label)}/promote`, { mode, person }, { timeout: 300000 })).data.data,
        onMutate: (v) => {
            // Đóng mọi hộp thoại ngay — giống nút "Người cũ" — và báo đang làm.
            setXem(null);
            setNhapTin(null);
            toast.current?.show({
                severity: 'info',
                summary: `Đang thêm ${hienTen(v.label, t)} vào nhận diện…`,
                detail: 'Đang huấn luyện và đổi tên lịch sử, khoảng 10 giây.',
                sticky: true,
                closable: false
            });
        },
        onSuccess: (d, v) => {
            toast.current?.clear();
            if (v.mode === 'person') setBanNhap((b) => ({ ...b, [v.label]: undefined }));
            const gop = (d.merged ?? []) as { label: string; updated: number }[];
            bao(
                'success',
                `${hienTen(v.label, t)} → ${hienTen(d.person.full_name, t)}`,
                [
                    `Đã huấn luyện ${d.samples} ảnh và đổi tên ${d.relabeled} lượt xuất hiện.`,
                    gop.length ? `Nhận diện lại lịch sử: gom thêm ${gop.map((g) => `${hienTen(g.label, t)} (${g.updated} lượt)`).join(', ')}.` : ''
                ]
                    .filter(Boolean)
                    .join(' ')
            );
            setXem(null);
            setNhapTin(null);
            lamMoiDuLieu();
        },
        onError: (e: any, v) => {
            toast.current?.clear();
            bao('error', 'Chưa thêm được vào nhận diện', e?.response?.data?.message || e?.message);
            if (v.mode === 'person') setNhapTin(v.hoSo); // mở lại, giữ nguyên thông tin đã nhập
        }
    });

    const xoaNguoiLa = useMutation({
        mutationFn: async (label: string) => (await axios.delete(`${API}/face/strangers/${encodeURIComponent(label)}`)).data.data,
        onSuccess: (d) => {
            bao('success', `Đã xoá ${hienTen(d.label, t)}`, `Xoá ${d.deleted} lượt xuất hiện.`);
            setXem(null);
            lamMoiDuLieu();
        },
        onError: (e: any) => bao('error', 'Không xoá được', e?.response?.data?.message || e?.message)
    });

    const dangBan = themVao.isPending || doiTrangThai.isPending || xoaNguoiLa.isPending;

    const themLamNguoiCu = (r: HoSoNguoiLa) =>
        confirmDialog({
            header: 'Thêm vào nhận diện làm "Người cũ"',
            icon: 'pi pi-user-plus',
            message: (
                <div style={{ maxWidth: '30rem' }}>
                    <p className="mt-0">
                        {hienTen(r.label, t)} sẽ thành <b>Người cũ</b> với số thứ tự kế tiếp, không cần nhập thông tin. Sau này vẫn bổ sung tên thật được ở trang Nhân sự.
                    </p>
                    <ul className="m-0 pl-3 text-600">
                        <li>Huấn luyện bằng {r.samples.length} ảnh mẫu, vào chung model với nhân sự.</li>
                        <li>Đổi tên {r.appearances} lượt xuất hiện cũ sang Người cũ.</li>
                        <li>Nhận diện lại các người lạ khác: ai trùng người này thì gom về luôn.</li>
                    </ul>
                </div>
            ),
            acceptLabel: 'Thêm vào nhận diện',
            rejectLabel: 'Huỷ',
            accept: () => themVao.mutate({ label: r.label, mode: 'returning', hoSo: r })
        });

    const nutThaoTac = (r: HoSoNguoiLa, lon = false) => {
        if (r.status === 'promoted') return null;
        if (themVao.isPending && themVao.variables?.label === r.label) {
            return <Tag value="Đang thêm vào nhận diện…" icon="pi pi-spin pi-spinner" severity="info" rounded />;
        }
        const du = r.samples.length >= TOI_THIEU;
        const size = lon ? undefined : ('small' as const);
        return (
            <div className="flex flex-wrap gap-2 align-items-center">
                <Button
                    label="Người cũ"
                    icon="pi pi-user-plus"
                    size={size}
                    disabled={!du || dangBan}
                    tooltip={!du ? `Cần ít nhất ${TOI_THIEU} ảnh tốt` : 'Thêm vào nhận diện làm "Người cũ N"'}
                    tooltipOptions={{ position: 'top', showOnDisabled: true }}
                    onClick={() => themLamNguoiCu(r)}
                />
                <Button
                    label="Nhân sự…"
                    icon="pi pi-id-card"
                    size={size}
                    outlined
                    disabled={!du || dangBan}
                    tooltip="Thêm vào nhận diện với đầy đủ thông tin"
                    tooltipOptions={{ position: 'top', showOnDisabled: true }}
                    onClick={() => setNhapTin(r)}
                />
                {r.status !== 'held' && (
                    <Button label="Để chờ" icon="pi pi-clock" size={size} text disabled={dangBan} onClick={() => doiTrangThai.mutate({ label: r.label, status: 'held' })} />
                )}
                <Button
                    label="Xoá"
                    icon="pi pi-trash"
                    size={size}
                    text
                    severity="danger"
                    disabled={dangBan}
                    onClick={() =>
                        confirmDialog({
                            header: 'Xoá người lạ',
                            icon: 'pi pi-exclamation-triangle',
                            message: `Xoá hẳn ${hienTen(r.label, t)} và ${r.appearances} lượt xuất hiện khỏi lịch sử? Không hoàn tác được trên trang. Lần sau camera gặp lại người này sẽ ghi thành người lạ mới.`,
                            acceptLabel: 'Xoá',
                            rejectLabel: 'Huỷ',
                            acceptClassName: 'p-button-danger',
                            accept: () => xoaNguoiLa.mutate(r.label)
                        })
                    }
                />
            </div>
        );
    };

    const cotTrangThai = (r: HoSoNguoiLa) => {
        const m = TRANG_THAI[r.status];
        return (
            <div className="flex flex-column gap-1 align-items-start">
                <Tag value={m.ten} severity={m.severity} rounded style={m.muted ? { background: 'var(--surface-300)', color: 'var(--text-color-secondary)' } : undefined} />
                {r.status === 'promoted' && r.promoted_name && (
                    <span className="text-sm">
                        → <b>{hienTen(r.promoted_name, t)}</b>
                        {r.promoted_kind === 'merged' && <span className="text-500"> (gom khi nhận diện lại)</span>}
                    </span>
                )}
            </div>
        );
    };

    const cotAnh = (r: HoSoNguoiLa) => {
        const loai = Object.entries(r.rejected_reasons ?? {});
        return (
            <div className="flex flex-column gap-1">
                <span>
                    <b className={r.samples.length >= TOI_THIEU ? 'text-green-600' : 'text-900'}>{r.good_count}</b>
                    <span className="text-500"> tốt / {r.total_crops} ảnh</span>
                </span>
                {!r.evaluated && <small className="text-orange-500">có ảnh mới chưa chấm</small>}
                {loai.length > 0 && <small className="text-500">loại: {loai.map(([k, v]) => `${v} ${k}`).join(', ')}</small>}
            </div>
        );
    };

    return (
        <div>
            <Toast ref={toast} />

            <div className="flex flex-wrap gap-2 align-items-center mb-3">
                <SelectButton value={loc} onChange={(e) => e.value && setLoc(e.value)} options={LOC.map((o) => ({ ...o, label: `${o.label}${o.value === 'can' ? ` (${(dem.pending ?? 0) + (dem.held ?? 0)})` : o.value !== 'all' ? ` (${dem[o.value] ?? 0})` : ''}` }))} />
                <div className="flex-1" />
                <Button
                    label="Chấm ảnh mới"
                    icon="pi pi-refresh"
                    outlined
                    loading={lamMoi.isPending}
                    onClick={() => lamMoi.mutate()}
                    tooltip="Hệ thống tự chấm mỗi 10 phút; bấm để chấm ngay"
                    tooltipOptions={{ position: 'top' }}
                />
            </div>

            {/* Rà soát lịch sử bằng video */}
            <div className="surface-50 border-round p-3 mb-3 flex flex-wrap align-items-center gap-3">
                <div className="flex-1" style={{ minWidth: '18rem' }}>
                    <div className="font-medium">Rà soát lịch sử bằng video</div>
                    <div className="text-sm text-600">
                        Đọc lại đúng đoạn video của từng lượt người lạ (mọi ngày), để model nhận diện mọi khuôn mặt trong đoạn: ai là nhân sự hoặc người cũ thì đổi tên lượt đó;
                        người lạ còn thiếu ảnh thì tách thêm ảnh mặt. Lượt mới được làm ngay lúc quay xong; lượt cũ được rà dần mỗi 10 phút.
                    </div>
                    {raSoat && (
                        <div className="text-sm mt-2">
                            {raSoat.running ? (
                                <span className="text-primary">
                                    <i className="pi pi-spin pi-spinner mr-1" />
                                    Đang rà {raSoat.done_videos}/{raSoat.total_videos} video
                                </span>
                            ) : (
                                <span className="text-600">Còn {raSoat.remaining_rows} lượt chưa rà</span>
                            )}
                            {(raSoat.relabeled > 0 || raSoat.added_crops > 0 || raSoat.unreadable > 0) && (
                                <span className="text-600">
                                    {' · '}đã đổi tên <b>{raSoat.relabeled}</b> lượt · tách thêm <b>{raSoat.added_crops}</b> ảnh
                                    {raSoat.unreadable > 0 && <> · {raSoat.unreadable} video không còn đọc được</>}
                                </span>
                            )}
                        </div>
                    )}
                    {raSoat?.last?.length > 0 && (
                        <details className="text-sm mt-1">
                            <summary className="cursor-pointer text-600">Các lượt vừa được nhận ra ({raSoat.last.length})</summary>
                            <ul className="m-0 mt-1 pl-3">
                                {raSoat.last.map((x: any, i: number) => (
                                    <li key={i}>
                                        {hienTen(x.label, t) || 'Người lạ chưa có nhãn'} lúc {ngay(x.at)} → <b>{hienTen(x.to, t)}</b> <span className="text-500">({x.votes} khuôn mặt)</span>
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                </div>
                <Button
                    label={raSoat?.running ? 'Đang rà soát…' : 'Rà soát toàn bộ'}
                    icon="pi pi-video"
                    disabled={raSoat?.running || !raSoat?.remaining_rows}
                    loading={batDauRaSoat.isPending}
                    onClick={() => batDauRaSoat.mutate()}
                />
            </div>

            <Message
                severity="info"
                className="w-full justify-content-start mb-3"
                text={`Người lạ có từ ${TOI_THIEU} ảnh mặt tốt trở lên mới duyệt được. Thêm vào nhận diện thì huấn luyện vào chung model với nhân sự và đổi tên toàn bộ lịch sử xuất hiện. Hệ thống không bao giờ tự thêm người lạ.`}
            />

            <DataTable value={hien} loading={isLoading} dataKey="label" size="small" paginator rows={10} emptyMessage="Không có người lạ nào trong mục này." scrollable>
                <Column
                    header="Người lạ"
                    style={{ minWidth: '13rem' }}
                    body={(r: HoSoNguoiLa) => (
                        <div className="flex align-items-center gap-2 cursor-pointer" onClick={() => setXem(r)}>
                            {r.avatar ? (
                                <img src={r.avatar} alt="" width={44} height={44} className="border-round" style={{ objectFit: 'cover' }} />
                            ) : (
                                <span className="flex align-items-center justify-content-center border-round surface-200" style={{ width: 44, height: 44 }}>
                                    <i className="pi pi-user text-500" />
                                </span>
                            )}
                            <span className="font-medium">{hienTen(r.label, t)}</span>
                        </div>
                    )}
                />
                <Column header="Trạng thái" body={cotTrangThai} style={{ minWidth: '10rem' }} />
                <Column header="Ảnh mặt" body={cotAnh} style={{ minWidth: '10rem' }} />
                <Column header="Lượt xuất hiện" field="appearances" style={{ width: '8rem' }} className="text-center" />
                <Column
                    header="Thời gian"
                    style={{ minWidth: '11rem' }}
                    body={(r: HoSoNguoiLa) => (
                        <div className="text-sm">
                            <div>Đầu: {ngay(r.first_seen)}</div>
                            <div className="text-500">Cuối: {ngay(r.last_seen)}</div>
                        </div>
                    )}
                />
                <Column header="Camera" style={{ minWidth: '8rem' }} body={(r: HoSoNguoiLa) => <div className="flex flex-wrap gap-1">{r.cameras.map((c) => <Tag key={c} value={c} severity="info" />)}</div>} />
                <Column
                    header="Thao tác"
                    style={{ minWidth: '22rem' }}
                    body={(r: HoSoNguoiLa) => (
                        <div className="flex gap-2 align-items-center">
                            <Button icon="pi pi-eye" rounded text tooltip="Xem ảnh và video" tooltipOptions={{ position: 'top' }} onClick={() => setXem(r)} />
                            {nutThaoTac(r)}
                        </div>
                    )}
                />
            </DataTable>

            <ChiTiet hoSo={xem} onHide={() => setXem(null)} onXemVideo={setDangXemVideo} thaoTac={xem ? nutThaoTac(xem, true) : null} />
            <XemVideoDialog row={dangXemVideo} onHide={() => setDangXemVideo(null)} />
            <NhapThongTin
                hoSo={nhapTin}
                banDau={nhapTin ? banNhap[nhapTin.label] : undefined}
                onHide={() => setNhapTin(null)}
                onLuu={(person) => {
                    if (!nhapTin) return;
                    setBanNhap((b) => ({ ...b, [nhapTin.label]: person }));
                    themVao.mutate({ label: nhapTin.label, mode: 'person', person, hoSo: nhapTin });
                }}
            />
        </div>
    );
}

/** Ảnh mẫu sẽ đưa vào huấn luyện + các lượt xuất hiện kèm video. */
function ChiTiet({ hoSo, onHide, onXemVideo, thaoTac }: { hoSo: HoSoNguoiLa | null; onHide: () => void; onXemVideo: (r: PersonAppearance) => void; thaoTac: React.ReactNode }) {
    const { t } = useTranslation();
    const { data: luot, isLoading } = useQuery<PersonAppearance[]>({
        queryKey: ['person-appearances', 'stranger-review', hoSo?.label],
        enabled: !!hoSo && hoSo.status !== 'promoted',
        queryFn: async () =>
            ((await axios.get(`${API}/person-appearances`, { params: { group: `s:${hoSo!.label}`, limit: 300, page: 1 } })).data.data as PersonAppearance[]).reverse()
    });

    return (
        <Dialog header={hoSo ? hienTen(hoSo.label, t) : ''} visible={!!hoSo} onHide={onHide} style={{ width: '64rem', maxWidth: '96vw' }} dismissableMask>
            {hoSo && (
                <div className="flex flex-column gap-3">
                    <div>
                        <div className="font-medium mb-2">
                            Ảnh mẫu dùng để huấn luyện ({hoSo.samples.length})
                            <span className="text-500 font-normal text-sm ml-2">— đã lọc mờ/nhỏ/nghiêng, bỏ ảnh trùng và ảnh không giống phần còn lại</span>
                        </div>
                        {hoSo.samples.length ? (
                            <div className="flex flex-wrap gap-2">
                                {hoSo.samples.map((u) => (
                                    <img key={u} src={u} alt="" width={76} height={76} className="border-round" style={{ objectFit: 'cover' }} />
                                ))}
                            </div>
                        ) : (
                            <Message severity="warn" text="Chưa có ảnh nào đạt — chờ người này xuất hiện thêm." />
                        )}
                    </div>

                    {thaoTac && <div className="surface-50 border-round p-3">{thaoTac}</div>}

                    {hoSo.status !== 'promoted' && (
                        <div>
                            <div className="font-medium mb-2">Các lượt xuất hiện ({hoSo.appearances})</div>
                            <DataTable value={luot ?? []} loading={isLoading} size="small" paginator rows={8} dataKey="_id" emptyMessage="—">
                                <Column
                                    header="Ảnh"
                                    style={{ width: '5rem' }}
                                    body={(r: PersonAppearance) => (r.face_image_urls?.[0] ? <img src={r.face_image_urls[0]} alt="" width={40} height={40} className="border-round" style={{ objectFit: 'cover' }} /> : '—')}
                                />
                                <Column header="Lúc" body={(r: PersonAppearance) => ngay(r.appearances?.start_time as any)} />
                                <Column header="Camera" body={(r: any) => r.camera?.camera_code ?? '—'} />
                                <Column header="Video" style={{ width: '5rem' }} body={(r: PersonAppearance) => <NutXemVideo row={r} onXem={onXemVideo} />} />
                            </DataTable>
                        </div>
                    )}
                </div>
            )}
        </Dialog>
    );
}

/** Thêm vào nhận diện với đủ thông tin — cùng ba trường bắt buộc như trang Nhân sự. */
function NhapThongTin({ hoSo, banDau, onHide, onLuu }: { hoSo: HoSoNguoiLa | null; banDau?: any; onHide: () => void; onLuu: (p: any) => void }) {
    const { t } = useTranslation();
    const [ten, setTen] = useState('');
    const [gioi, setGioi] = useState<string | null>(null);
    const [sinh, setSinh] = useState<Date | null>(null);
    const [chucVu, setChucVu] = useState<string | undefined>(undefined);
    const [dt, setDt] = useState('');
    const [email, setEmail] = useState('');
    const du = ten.trim() && gioi && sinh;

    return (
        <Dialog
            header={hoSo ? `${hienTen(hoSo.label, t)} → thêm làm nhân sự` : ''}
            visible={!!hoSo}
            onHide={onHide}
            onShow={() => {
                setTen(banDau?.full_name ?? '');
                setGioi(banDau?.gender ?? null);
                setSinh(banDau?.birth_date ? new Date(`${banDau.birth_date}T00:00:00`) : null);
                setChucVu(banDau?.position_id ?? undefined);
                setDt(banDau?.phone_number ?? '');
                setEmail(banDau?.email ?? '');
            }}
            style={{ width: '34rem', maxWidth: '95vw' }}
            className="p-fluid"
            footer={
                <>
                    <Button label="Huỷ" icon="pi pi-times" text onClick={onHide} />
                    <Button
                        label="Thêm và huấn luyện"
                        icon="pi pi-check"
                        disabled={!du}
                        onClick={() =>
                            onLuu({
                                full_name: chuanTen(ten),
                                gender: gioi,
                                // Lưu ngày theo giờ địa phương, không lệch sang hôm trước vì UTC.
                                birth_date: sinh ? format(sinh, 'yyyy-MM-dd') : '',
                                position_id: chucVu ?? null,
                                phone_number: dt,
                                email
                            })
                        }
                    />
                </>
            }
        >
            {hoSo && (
                <div className="flex flex-column gap-3">
                    <div className="flex align-items-center gap-2">
                        {hoSo.samples.slice(0, 6).map((u) => (
                            <img key={u} src={u} alt="" width={48} height={48} className="border-round" style={{ objectFit: 'cover' }} />
                        ))}
                    </div>
                    <div className="field m-0">
                        <label>Họ và tên *</label>
                        <InputText value={ten} onChange={(e) => setTen(e.target.value)} autoFocus />
                        {ten.trim() && <small className="text-500">Lưu là: {chuanTen(ten)}</small>}
                    </div>
                    <div className="grid m-0">
                        <div className="col-6 pl-0">
                            <label>Giới tính *</label>
                            <Dropdown
                                value={gioi}
                                onChange={(e) => setGioi(e.value)}
                                options={[
                                    { label: t('Male'), value: 'Male' },
                                    { label: t('Female'), value: 'Female' },
                                    { label: t('Other'), value: 'Other' }
                                ]}
                                placeholder="Chọn"
                            />
                        </div>
                        <div className="col-6 pr-0">
                            <label>Ngày sinh *</label>
                            <Calendar value={sinh} onChange={(e) => setSinh((e.value as Date) ?? null)} dateFormat="dd/mm/yy" maxDate={new Date()} showIcon />
                        </div>
                    </div>
                    <div>
                        <label>Chức vụ</label>
                        <ForeignKeySelect value={chucVu} onChange={setChucVu} endpoint="positions" displayField="position_display" placeholder="Chọn (không bắt buộc)" />
                    </div>
                    <div className="grid m-0">
                        <div className="col-6 pl-0">
                            <label>Số điện thoại</label>
                            <InputText value={dt} onChange={(e) => setDt(e.target.value)} />
                        </div>
                        <div className="col-6 pr-0">
                            <label>Email</label>
                            <InputText value={email} onChange={(e) => setEmail(e.target.value)} />
                        </div>
                    </div>
                </div>
            )}
        </Dialog>
    );
}
