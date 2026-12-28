'use client';
import CameraName from '@/layout/components/CameraName';

/**
 * Trang quản lý luồng ghi danh không chạm.
 *
 * Luồng này chạy NGOÀI màn hình: người đứng trước camera, quản trị viên ra hiệu
 * bằng tay, hệ thống tự tạo hồ sơ và huấn luyện. Khi mọi thứ trôi chảy thì không
 * ai cần trang này. Nó tồn tại cho lúc có trục trặc, và phải trả lời được ba câu:
 *
 *   Bây giờ máy đang làm gì?      → khối "Phiên đang chạy"
 *   Lúc trước đã xảy ra chuyện gì? → bảng nhật ký
 *   Còn hồ sơ nào dở dang?         → bảng chờ bổ sung
 *
 * Câu thứ ba là quan trọng nhất về lâu dài: luồng tự động chỉ hỏi tên và ngày
 * sinh, nên mọi hồ sơ nó tạo ra đều thiếu email, chức vụ, số điện thoại. Nếu
 * không gom lại một chỗ thì chúng lẫn vào danh sách nhân sự và không ai nhớ để bổ
 * sung.
 */

import axios from 'axios';
import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BreadCrumb } from 'primereact/breadcrumb';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Tag } from 'primereact/tag';
import { Button } from 'primereact/button';
import { ProgressBar } from 'primereact/progressbar';
import { Message } from 'primereact/message';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import Link from 'next/link';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

const DIRECTION_VI: Record<string, string> = {
    Front: 'Chính diện',
    Left: 'Trái',
    Right: 'Phải',
    Up: 'Ngước',
    Down: 'Cúi'
};

const STATE_VI: Record<string, string> = {
    idle: 'Nghỉ',
    armed: 'Chờ ra hiệu',
    briefing: 'Đang đọc yêu cầu',
    staging: 'Căn vị trí',
    capture: 'Đang quay',
    identity: 'Chờ tên và ngày sinh',
    confirm: 'Chờ xác nhận',
    approve: 'Chờ quản trị viên duyệt',
    training: 'Đang huấn luyện',
    verify: 'Đang thử nhận diện',
    done: 'Hoàn tất',
    cancelled: 'Đã huỷ'
};

const OUTCOME_META: Record<string, { label: string; severity: 'success' | 'danger' | 'warning' | 'info' }> = {
    done: { label: 'Hoàn tất', severity: 'success' },
    failed: { label: 'Lỗi', severity: 'danger' },
    cancelled: { label: 'Đã huỷ', severity: 'warning' },
    running: { label: 'Đang chạy', severity: 'info' }
};

const when = (seconds?: number | null) => (seconds ? format(new Date(seconds * 1000), 'dd/MM/yyyy HH:mm:ss') : '—');

export default function AutomationPage() {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const [error, setError] = useState<string | null>(null);

    // Phiên đang chạy: hỏi lại mỗi 2 giây khi có phiên, 10 giây khi nghỉ.
    // Trạng thái đổi trong vài giây nên hỏi thưa hơn là nhìn thấy thông tin cũ;
    // còn lúc nghỉ thì hỏi dày chỉ tốn công cho cả hai phía.
    const { data: live } = useQuery<any>({
        queryKey: ['enroll', 'status'],
        queryFn: async () => (await axios.get(`${API}/enroll/status`)).data.data,
        // Lúc nhàn rỗi trước đây hỏi 10 giây/lần. Giờ trang có chỉ báo "đã thấy quản
        // trị viên chưa", mà người đứng trước camera thì không chờ nổi 10 giây để
        // biết máy có thấy mình không — 3 giây là mức thấy được mà vẫn nhẹ, vì
        // /enroll/status chỉ đọc biến trong bộ nhớ.
        refetchInterval: (q) => ((q.state.data as any)?.state && (q.state.data as any).state !== 'idle' ? 2000 : 3000)
    });

    const { data: history } = useQuery<any>({
        queryKey: ['enroll', 'history'],
        queryFn: async () => (await axios.get(`${API}/enroll/history`)).data.data,
        refetchInterval: 15000
    });

    const { data: pending } = useQuery<any[]>({
        queryKey: ['enroll', 'pending-review'],
        queryFn: async () => (await axios.get(`${API}/enroll/pending-review`)).data.data,
        refetchInterval: 30000
    });

    const { data: cameras } = useQuery<any[]>({
        queryKey: ['cameras', 'dropdown'],
        queryFn: async () => (await axios.get(`${API}/cameras/dropdown`)).data.data,
        staleTime: 60_000
    });

    // Khả năng loa/micro của từng camera. Hỏi một lượt cho cả danh sách rồi ghép
    // lại, thay vì mỗi dòng một lượt gọi.
    const { data: audioMap } = useQuery<Record<string, any>>({
        queryKey: ['enroll', 'audio', (cameras ?? []).map((c) => c._id).join(',')],
        enabled: !!cameras?.length,
        queryFn: async () => {
            const out: Record<string, any> = {};
            await Promise.all(
                (cameras ?? []).map(async (c: any) => {
                    const code = String(c.camera_display || '').split(' - ')[0];
                    try {
                        const r = await axios.get(`${API}/enroll/audio/${encodeURIComponent(code)}`, {
                            params: { connection_string: c.connection_string }
                        });
                        out[c._id] = r.data.data;
                    } catch {
                        out[c._id] = null;
                    }
                })
            );
            return out;
        }
    });

    const cancel = useMutation({
        mutationFn: async () => (await axios.post(`${API}/enroll/cancel`, {})).data.data,
        onSuccess: () => qc.invalidateQueries({ queryKey: ['enroll'] }),
        onError: (e: any) => setError(e?.response?.data?.message || e.message)
    });

    const markReviewed = useMutation({
        mutationFn: async (personId: string) => (await axios.post(`${API}/enroll/${personId}/reviewed`, {})).data.data,
        onSuccess: () => qc.invalidateQueries({ queryKey: ['enroll', 'pending-review'] }),
        onError: (e: any) => setError(e?.response?.data?.message || e.message)
    });

    const busy = live?.state && live.state !== 'idle';
    const summary = history?.summary;

    const coverage = useMemo(() => {
        const done: string[] = live?.coverage?.done ?? [];
        return { done, pct: Math.round((done.length / 5) * 100) };
    }, [live]);

    /** Trường nào còn trống trong hồ sơ do máy tạo. */
    const missingFields = (row: any) => {
        const gaps: string[] = [];
        if (!row.email) gaps.push('Email');
        if (!row.phone_number) gaps.push('SĐT');
        if (!row.address) gaps.push('Địa chỉ');
        if (!row.position_id) gaps.push('Chức vụ');
        return gaps;
    };

    const breadcrumbHome = { icon: 'pi pi-home', to: '/' };
    const breadcrumbItems = [{ label: 'Ghi danh tự động' }];

    return (
        <div className="main-layout">
            <BreadCrumb home={breadcrumbHome} model={breadcrumbItems} />

            <div className="page-head">
                <div>
                    <h1 className="page-head-title">Ghi danh tự động</h1>
                    <div className="page-head-count">
                        {summary ? `${summary.total} phiên đã chạy · ${summary.people_added} người đã thêm` : '—'}
                    </div>
                </div>
                {busy && <Button label="Huỷ phiên" icon="pi pi-times" severity="danger" outlined onClick={() => cancel.mutate()} loading={cancel.isPending} />}
            </div>

            {error && <Message severity="error" text={error} className="w-full mb-3" />}

            {/* ---------------- Phiên đang chạy ---------------- */}
            <div className="filter-card">
                <div className="filter-card-head" style={{ cursor: 'default' }}>
                    <span className="filter-card-title">
                        <i className="pi pi-bolt" />
                        Phiên đang chạy
                    </span>
                    {busy ? (
                        <Tag severity="info" value={STATE_VI[live?.state] ?? live?.state} />
                    ) : (
                        <span style={{ color: 'var(--text-color-secondary)', fontSize: '.85rem' }}>{STATE_VI.idle}</span>
                    )}
                </div>
                <div className="filter-card-body">
                    {!busy ? (
                        <div>
                            <p className="m-0 mb-3" style={{ color: 'var(--text-color-secondary)' }}>
                                Không có phiên nào. Phiên bắt đầu khi hệ thống nhận ra quản trị viên trước camera chính, rồi thấy bàn tay mở của quản trị viên. Không cần bấm gì trên trang này.
                            </p>
                            {/* Chỉ báo sống: không có nó thì người dùng đứng trước camera giơ tay
                                mà không biết hệ thống đã thấy mình chưa, và không phân biệt được
                                "chưa nhận ra mặt" với "nhận rồi nhưng chưa thấy tay". */}
                            <div className="flex flex-wrap align-items-center gap-3">
                                <div className="flex align-items-center gap-2">
                                    <span style={{ fontSize: '.85rem', color: 'var(--text-color-secondary)' }}>Thấy quản trị viên</span>
                                    <Tag severity={live?.admin_in_frame ? 'success' : 'warning'} value={live?.admin_in_frame ? 'Có' : 'Chưa'} />
                                </div>
                                <div className="flex align-items-center gap-2">
                                    <span style={{ fontSize: '.85rem', color: 'var(--text-color-secondary)' }}>Đang chờ bàn tay</span>
                                    <Tag severity={live?.gesture?.armed ? 'info' : 'warning'} value={live?.gesture?.armed ? 'Có' : 'Chưa'} />
                                </div>
                                {live?.gesture?.current && (
                                    <div className="flex align-items-center gap-2">
                                        <span style={{ fontSize: '.85rem', color: 'var(--text-color-secondary)' }}>Cử chỉ đang thấy</span>
                                        <Tag severity="warning" value={live.gesture.current} />
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="grid">
                            <div className="col-12 md:col-4">
                                <label>Camera</label>
                                <div className="mono">{live.camera_code ?? '—'}</div>
                            </div>
                            <div className="col-12 md:col-4">
                                <label>Quản trị viên trong khung hình</label>
                                <Tag severity={live.admin_in_frame ? 'success' : 'warning'} value={live.admin_in_frame ? 'Có' : 'Không'} />
                            </div>
                            <div className="col-12 md:col-4">
                                <label>Còn lại</label>
                                <div className="mono">{live.seconds_left != null ? `${live.seconds_left}s` : '—'}</div>
                            </div>

                            <div className="col-12">
                                <label>Góc mặt đã thu ({coverage.done.length}/5)</label>
                                <ProgressBar value={coverage.pct} showValue={false} style={{ height: 8 }} />
                                <div className="flex flex-wrap gap-1 mt-2">
                                    {['Front', 'Left', 'Right', 'Up', 'Down'].map((d) => (
                                        <Tag key={d} severity={coverage.done.includes(d) ? 'success' : 'warning'} value={DIRECTION_VI[d]} />
                                    ))}
                                </div>
                            </div>

                            {live.identity?.full_name && (
                                <div className="col-12 md:col-6">
                                    <label>Danh tính đã nhận</label>
                                    <div>
                                        {live.identity.full_name} · {live.identity.birth_date}
                                    </div>
                                </div>
                            )}

                            <div className="col-12 md:col-6">
                                <label>Mô hình cử chỉ</label>
                                {/* Hai cờ này là bằng chứng cho yêu cầu "không chạy liên tục":
                                    nạp chỉ khi bật, và bật chỉ ở những bước cần chờ tay. */}
                                <div className="flex gap-2">
                                    <Tag severity={live.gesture?.armed ? 'info' : 'warning'} value={live.gesture?.armed ? 'Đang bật' : 'Tắt'} />
                                    <Tag severity={live.gesture?.model_loaded ? 'info' : 'warning'} value={live.gesture?.model_loaded ? 'Đã nạp' : 'Chưa nạp'} />
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ---------------- Camera sẵn sàng ---------------- */}
            <div className="filter-card">
                <div className="filter-card-head" style={{ cursor: 'default' }}>
                    <span className="filter-card-title">
                        <i className="pi pi-volume-up" />
                        Camera đủ điều kiện
                    </span>
                </div>
                <div className="entity-table-wrap">
                <DataTable value={cameras ?? []} size="small" emptyMessage="Chưa có camera nào">
                    <Column header="Camera" body={(r) => <CameraName name={r.camera_display} isMain={r.is_main} />} />
                    <Column
                        header="Loa"
                        body={(r) => <Tag severity={audioMap?.[r._id]?.can_speak ? 'success' : 'danger'} value={audioMap?.[r._id]?.can_speak ? 'Có' : 'Không'} />}
                    />
                    <Column
                        header="Micro"
                        body={(r) => <Tag severity={audioMap?.[r._id]?.can_listen ? 'success' : 'danger'} value={audioMap?.[r._id]?.can_listen ? 'Có' : 'Không'} />}
                    />
                    <Column header="Ghi chú" body={(r) => <span style={{ color: 'var(--text-color-secondary)' }}>{audioMap?.[r._id]?.note ?? '—'}</span>} className="col-hide-sm" headerClassName="col-hide-sm" />
                </DataTable>
                </div>
                <div className="filter-card-foot" style={{ justifyContent: 'flex-start' }}>
                    <small style={{ color: 'var(--text-color-secondary)' }}>
                        Lắp loa và micro cho camera IP rồi khai báo <code>ENROLL_AUDIO_MAP=&quot;CAM002=local&quot;</code> là camera đó dùng được ngay, không cần sửa mã.
                    </small>
                </div>
            </div>

            {/* ---------------- Hồ sơ chờ bổ sung ---------------- */}
            <div className="filter-card">
                <div className="filter-card-head" style={{ cursor: 'default' }}>
                    <span className="filter-card-title">
                        <i className="pi pi-user-edit" />
                        Hồ sơ do máy tạo, chờ bổ sung
                    </span>
                    {!!pending?.filter((p) => p.needs_review).length && <span className="filter-badge">{pending.filter((p) => p.needs_review).length}</span>}
                </div>
                <div className="entity-table-wrap">
                <DataTable value={pending ?? []} size="small" emptyMessage="Chưa có hồ sơ nào được tạo tự động">
                    <Column header="Mã" body={(r) => <span className="mono">{r.person_code}</span>} />
                    <Column header="Họ tên" field="full_name" />
                    <Column header="Ngày sinh" body={(r) => <span className="cell-datetime">{r.birth_date ? format(new Date(r.birth_date), 'dd/MM/yyyy') : '—'}</span>} className="col-hide-sm" headerClassName="col-hide-sm" />
                    <Column
                        header="Còn thiếu"
                        body={(r) => {
                            const gaps = missingFields(r);
                            return gaps.length ? (
                                <div className="flex flex-wrap gap-1">
                                    {gaps.map((g) => (
                                        <Tag key={g} severity="warning" value={g} />
                                    ))}
                                </div>
                            ) : (
                                <Tag severity="success" value="Đủ" />
                            );
                        }}
                    />
                    <Column header="Model AI" body={(r) => <Tag severity={r.face_status === 'trained' ? 'success' : 'warning'} value={r.face_status ?? 'none'} />} className="col-hide-sm" headerClassName="col-hide-sm" />
                    <Column header="Tạo lúc" body={(r) => <span className="cell-datetime">{r.created_at ? format(new Date(r.created_at), 'dd/MM/yyyy HH:mm') : '—'}</span>} className="col-hide-md" headerClassName="col-hide-md" />
                    <Column
                        header="Thao tác"
                        className="cell-actions"
                        body={(r) => (
                            <div className="flex gap-1 justify-content-end">
                                <Link href="/person_managements">
                                    <Button icon="pi pi-pencil" text rounded tooltip="Bổ sung thông tin" tooltipOptions={{ position: 'top' }} />
                                </Link>
                                <Link href="/face_training">
                                    <Button icon="pi pi-images" text rounded tooltip="Thêm ảnh và huấn luyện lại" tooltipOptions={{ position: 'top' }} />
                                </Link>
                                {r.needs_review && (
                                    <Button
                                        icon="pi pi-check"
                                        text
                                        rounded
                                        severity="success"
                                        tooltip="Đánh dấu đã bổ sung xong"
                                        tooltipOptions={{ position: 'top' }}
                                        onClick={() => markReviewed.mutate(r._id)}
                                    />
                                )}
                            </div>
                        )}
                    />
                </DataTable>
                </div>
            </div>

            {/* ---------------- Nhật ký ---------------- */}
            <div className="filter-card">
                <div className="filter-card-head" style={{ cursor: 'default' }}>
                    <span className="filter-card-title">
                        <i className="pi pi-history" />
                        Nhật ký phiên
                    </span>
                </div>
                <div className="entity-table-wrap">
                <DataTable value={history?.sessions ?? []} size="small" emptyMessage="Chưa có phiên nào chạy" rows={20} paginator>
                    <Column header="Bắt đầu" body={(r) => <span className="cell-datetime">{when(r.started_at)}</span>} />
                    <Column header="Camera" body={(r) => <span className="mono">{r.camera_code ?? '—'}</span>} className="col-hide-sm" headerClassName="col-hide-sm" />
                    <Column header="Quản trị viên" body={(r) => r.admin_name ?? '—'} className="col-hide-md" headerClassName="col-hide-md" />
                    <Column
                        header="Kết cục"
                        body={(r) => {
                            const meta = OUTCOME_META[r.outcome] ?? { label: r.outcome, severity: 'info' as const };
                            return <Tag severity={meta.severity} value={meta.label} />;
                        }}
                    />
                    <Column header="Người được thêm" body={(r) => r.full_name ?? '—'} />
                    <Column header="Góc thu được" body={(r) => <span className="mono">{(r.angles ?? []).length}/5</span>} className="col-hide-md" headerClassName="col-hide-md" />
                    <Column
                        header="Lý do dừng"
                        body={(r) => <span style={{ color: 'var(--text-color-secondary)' }}>{r.error ?? '—'}</span>}
                        className="col-hide-md" headerClassName="col-hide-md"
                    />
                </DataTable>
                </div>
            </div>
        </div>
    );
}
