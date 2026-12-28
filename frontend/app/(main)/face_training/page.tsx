'use client';

/**
 * Quản trị việc huấn luyện nhận diện khuôn mặt.
 *
 * Ba nút, ba việc khác hẳn nhau — cố tình tách rời:
 *
 *   Duyệt            chỉ đổi cờ chờ duyệt (đỏ) -> đã duyệt (xanh). Không đụng model.
 *   Train thêm       tính đặc trưng cho ảnh MỚI của người đã duyệt rồi khớp lại
 *                    bộ phân lớp. Đặc trưng người cũ lấy từ kho nên chỉ ~0,4 giây.
 *   Train lại toàn bộ  tính lại đặc trưng cho MỌI ảnh của MỌI người. Hàng chục giây.
 */

import axios from 'axios';
import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Panel } from 'primereact/panel';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Dialog } from 'primereact/dialog';
import { Message } from 'primereact/message';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { TabView, TabPanel } from 'primereact/tabview';
import { useTranslation } from 'react-i18next';
import StrangerReview from './StrangerReview';
import { hienTen, laNguoiCu } from '@/modules/people/tenNguoi';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type FaceStatus = 'none' | 'processing' | 'pending' | 'approved' | 'trained';

interface Enrollment {
    _id: string;
    person_code: string;
    full_name: string;
    face_status: FaceStatus;
    /** Lỗi tách khuôn mặt chạy nền lần gần nhất; rỗng là không lỗi. */
    face_error?: string;
    face_video_url?: string;
    face_trained_at?: string | null;
    enroll_source?: string;
    needs_review?: boolean;
    image_count: number;
    preview_images: string[];
}

interface ModelPerson {
    name: string;
    samples: number;
}

interface ModelStatus {
    people: ModelPerson[];
    total_samples: number;
    legacy_samples: number;
    /** Cosine tối thiểu để nhận là người quen. Chỉ có ở bộ máy ArcFace. */
    threshold?: number;
    engine?: string;
    model_updated_at: string | null;
    training: boolean;
    /** Chung một kho: nhân sự + "Người cũ" (người lạ đã duyệt vào nhận diện). */
    staff_count?: number;
    returning_count?: number;
}

/** Đỏ = chờ duyệt, xanh = đã duyệt, xanh dương = đã nằm trong model.
 *  Tag của PrimeReact không có severity xám nên trạng thái "chưa có dữ liệu"
 *  phải tô bằng style thật. */
type TagSeverity = 'danger' | 'success' | 'info' | 'warning' | undefined;
// Giữ KHOÁ dịch, không giữ chữ đã dịch: hằng số ngoài component chỉ chạy một lần
// lúc nạp mô-đun nên đổi ngôn ngữ sau đó sẽ không cập nhật. Dịch lúc hiển thị.
const STATUS_META: Record<FaceStatus, { key: string; severity: TagSeverity; muted?: boolean }> = {
    none: { key: 'No data yet', severity: undefined, muted: true },
    processing: { key: 'Extracting faces', severity: 'warning' },
    pending: { key: 'Pending approval', severity: 'danger' },
    approved: { key: 'Approved', severity: 'success' },
    trained: { key: 'In the model', severity: 'info' }
};

export default function FaceTrainingPage() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const toast = useRef<Toast>(null);

    const [selected, setSelected] = useState<Enrollment[]>([]);
    const [preview, setPreview] = useState<Enrollment | null>(null);

    const { data: rows, isLoading } = useQuery<Enrollment[]>({
        queryKey: ['face', 'enrollments'],
        queryFn: async () => (await axios.get(`${API_BASE_URL}/face/enrollments`)).data.data,
        refetchOnMount: 'always',
        staleTime: 0,
        // Có người đang tách mặt nền thì tự làm mới để thấy họ chuyển sang Chờ duyệt,
        // khỏi phải bấm F5. Không ai đang xử lý thì thôi, không hỏi máy chủ vô ích.
        refetchInterval: (q) => ((q.state.data as Enrollment[] | undefined)?.some((r) => r.face_status === 'processing') ? 4000 : false)
    });

    const { data: model } = useQuery<ModelStatus>({
        queryKey: ['face', 'status'],
        queryFn: async () => (await axios.get(`${API_BASE_URL}/face/status`)).data.data,
        staleTime: 10_000,
        retry: false
    });

    // Số người lạ đang chờ duyệt — hiện ngay trên nhãn tab để không bị bỏ sót.
    const { data: nguoiLa } = useQuery<{ status: string }[]>({
        queryKey: ['face', 'strangers'],
        queryFn: async () => (await axios.get(`${API_BASE_URL}/face/strangers`)).data.data,
        staleTime: 30_000
    });
    const nguoiLaCho = (nguoiLa ?? []).filter((r) => r.status === 'pending').length;
    const [tab, setTab] = useState(0);

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ['face'] });
        setSelected([]);
    };

    const notify = (severity: 'success' | 'error' | 'info', summary: string, detail?: string) => toast.current?.show({ severity, summary, detail, life: 6000 });

    const approveMutation = useMutation({
        mutationFn: async ({ ids, approved }: { ids: string[]; approved: boolean }) => (await axios.post(`${API_BASE_URL}/face/approve`, { person_ids: ids, approved })).data.data,
        onSuccess: (d) => {
            notify('success', t('Approval updated'), `${d.modified} người → ${t(STATUS_META[d.face_status as FaceStatus].key)}`);
            refresh();
        },
        onError: (e: any) => notify('error', t('Could not update approval'), e?.response?.data?.message || e?.message)
    });

    const enrollMutation = useMutation({
        mutationFn: async (ids?: string[]) => (await axios.post(`${API_BASE_URL}/face/enroll`, ids?.length ? { person_ids: ids } : {})).data.data,
        onSuccess: (d) => {
            const failed = d.results.filter((r: any) => !r.ok);
            notify(failed.length ? 'info' : 'success', `Train thêm xong: ${d.trained}/${d.total}`, failed.length ? failed.map((f: any) => `${f.person}: ${f.detail}`).join(' | ') : undefined);
            refresh();
        },
        onError: (e: any) => notify('error', t('Incremental training failed'), e?.response?.data?.message || e?.message)
    });

    const retrainMutation = useMutation({
        mutationFn: async () => (await axios.post(`${API_BASE_URL}/face/retrain`, {})).data.data,
        onSuccess: (d) => {
            notify('success', t('Full retraining finished'), `${d.people} người · ${d.samples} mẫu · ${d.fit_seconds}s`);
            refresh();
        },
        onError: (e: any) => notify('error', t('Retraining failed'), e?.response?.data?.message || e?.message)
    });

    const forgetMutation = useMutation({
        mutationFn: async (id: string) => (await axios.delete(`${API_BASE_URL}/face/${id}`)).data.data,
        onSuccess: () => {
            notify('success', t('Removed from the model'));
            refresh();
        },
        onError: (e: any) => notify('error', t('Could not remove'), e?.response?.data?.message || e?.message)
    });

    const busy = approveMutation.isPending || enrollMutation.isPending || retrainMutation.isPending;

    const counts = useMemo(() => {
        const c: Record<string, number> = { none: 0, processing: 0, pending: 0, approved: 0, trained: 0 };
        (rows ?? []).forEach((r) => (c[r.face_status] = (c[r.face_status] ?? 0) + 1));
        return c;
    }, [rows]);

    const approvedIds = (rows ?? []).filter((r) => r.face_status === 'approved').map((r) => r._id);

    const statusBody = (row: Enrollment) => {
        const meta = STATUS_META[row.face_status] ?? STATUS_META.none;
        return (
            <div className="flex flex-column align-items-start gap-1">
                <Tag
                    value={t(meta.key)}
                    severity={meta.severity}
                    icon={row.face_status === 'processing' ? 'pi pi-spin pi-spinner' : undefined}
                    rounded
                    style={meta.muted ? { background: 'var(--surface-300)', color: 'var(--text-color-secondary)' } : undefined}
                />
                {/* Tách mặt chạy nền nên lỗi không hiện ở hộp thoại quay nữa — admin
                    đã đóng nó từ lâu. Phải hiện ở đây, không thì không ai biết. */}
                {row.face_error && (
                    <span className="text-red-500 text-xs" style={{ maxWidth: '14rem' }}>
                        <i className="pi pi-exclamation-triangle mr-1" style={{ fontSize: '0.7rem' }} />
                        Lần quay gần nhất lỗi: {row.face_error}
                    </span>
                )}
            </div>
        );
    };

    const previewBody = (row: Enrollment) => (
        <div className="flex align-items-center gap-1">
            {row.preview_images.slice(0, 4).map((url) => (
                <img key={url} src={url} alt="" width={34} height={34} className="border-round" style={{ objectFit: 'cover' }} />
            ))}
            {row.image_count > 4 && <span className="text-500 text-sm ml-1">+{row.image_count - 4}</span>}
            {row.image_count === 0 && <span className="text-500 text-sm">—</span>}
        </div>
    );

    const actionBody = (row: Enrollment) => (
        <div className="flex gap-1">
            <Button icon="pi pi-eye" className="p-button-text p-button-sm" tooltip="Xem ảnh và video" disabled={!row.image_count && !row.face_video_url} onClick={() => setPreview(row)} />
            {row.face_status === 'trained' && (
                <Button
                    icon="pi pi-user-minus"
                    className="p-button-text p-button-sm p-button-danger"
                    tooltip="Gỡ khỏi model"
                    onClick={() =>
                        confirmDialog({
                            message: `Gỡ ${row.full_name} khỏi model nhận diện? Ảnh trong CSDL vẫn giữ nguyên.`,
                            header: t('Confirm'),
                            icon: 'pi pi-exclamation-triangle',
                            accept: () => forgetMutation.mutate(row._id)
                        })
                    }
                />
            )}
        </div>
    );

    return (
        <div className="main-layout">
            <Toast ref={toast} />
            <ConfirmDialog />

            {/* Đầu trang cùng kiểu với các trang khác (11/12/2026). Trước đây là bốn
                thẻ màu đặc xếp sát nhau (đỏ, xanh lá, cam, xanh dương) — mắt không biết
                nhìn đâu trước. Giờ là một câu; chỉ việc đang chạy (tách mặt) mới có thẻ. */}
            <div className="page-head">
                <div>
                    <h1 className="page-head-title">{t('Face Training')}</h1>
                    <div className="page-head-count">
                        {[
                            `${counts.pending} người chờ duyệt`,
                            model ? `${model.people.length} người trong model (${model.staff_count ?? model.people.length} nhân sự, ${model.returning_count ?? 0} người cũ)` : `${counts.trained} người trong model`,
                            nguoiLaCho > 0 ? `${nguoiLaCho} người lạ chờ xem` : null
                        ]
                            .filter(Boolean)
                            .join(', ')}
                    </div>
                </div>
                {counts.processing > 0 && <Tag value={`Đang tách mặt: ${counts.processing}`} severity="warning" icon="pi pi-spin pi-spinner" rounded />}
            </div>

            <div className="card p-3">
                <TabView activeIndex={tab} onTabChange={(e) => setTab(e.index)}>
                    <TabPanel header="Nhân sự" leftIcon="pi pi-users mr-2">
                        {/* Ba nút, cố tình tách rời: duyệt không train, train thêm không train lại tất cả */}
                        <div className="flex flex-wrap gap-2 mb-3">
                            <Button
                                label={`Duyệt (${selected.length})`}
                                icon="pi pi-check"
                                severity="success"
                                disabled={busy || !selected.length}
                                loading={approveMutation.isPending}
                                onClick={() => approveMutation.mutate({ ids: selected.map((s) => s._id), approved: true })}
                            />
                            <Button label={`Bỏ duyệt (${selected.length})`} icon="pi pi-times" outlined disabled={busy || !selected.length} onClick={() => approveMutation.mutate({ ids: selected.map((s) => s._id), approved: false })} />
                            <div className="flex-1" />
                            <Button
                                label={`Train thêm (${approvedIds.length} người đã duyệt)`}
                                icon="pi pi-bolt"
                                disabled={busy || !approvedIds.length}
                                loading={enrollMutation.isPending}
                                onClick={() => enrollMutation.mutate(undefined)}
                                tooltip="Chỉ tính đặc trưng cho ảnh mới — khoảng 0,4 giây"
                            />
                            <Button
                                label="Train lại toàn bộ"
                                icon="pi pi-refresh"
                                severity="warning"
                                outlined
                                disabled={busy}
                                loading={retrainMutation.isPending}
                                onClick={() =>
                                    confirmDialog({
                                        message: t('This recomputes features for every image of every person. It takes tens of seconds and is CPU-heavy — run it when the system is idle. Continue?'),
                                        header: t('Retrain everything'),
                                        icon: 'pi pi-exclamation-triangle',
                                        accept: () => retrainMutation.mutate()
                                    })
                                }
                            />
                        </div>

                        {/* Bảng gọn (26/10/2026): cột phụ tự ẩn khi bảng hẹp (col-hide-*), mã
                    người theo xuống dưới tên — không phải cuộn ngang trên điện thoại. */}
                        <div className="entity-table-wrap">
                            <DataTable
                                value={rows ?? []}
                                loading={isLoading}
                                selectionMode="multiple"
                                selection={selected}
                                onSelectionChange={(e) => setSelected(e.value as Enrollment[])}
                                dataKey="_id"
                                // Người đã nằm trong model rồi thì không cần duyệt lại nữa. Người
                                // đang tách mặt nền thì chưa duyệt được — ảnh chưa về đủ.
                                isDataSelectable={(e) => !['trained', 'processing'].includes((e.data as Enrollment).face_status)}
                                paginator
                                rows={10}
                                emptyMessage="Chưa có ai trong danh sách."
                                size="small"
                            >
                                <Column selectionMode="multiple" headerStyle={{ width: '3rem' }} />
                                <Column field="face_status" header="Trạng thái" body={statusBody} className="col-hide-sm" headerClassName="col-hide-sm" />
                                <Column field="person_code" header="Mã" style={{ width: '9rem' }} className="col-hide-md" headerClassName="col-hide-md" />
                                <Column
                                    header="Họ tên"
                                    body={(row: Enrollment) => (
                                        <div className="flex align-items-center gap-2 flex-wrap">
                                            <span>
                                                {hienTen(row.full_name, t)}
                                                <span className="show-below-md text-sm" style={{ color: 'var(--text-color-secondary)' }}>
                                                    {row.person_code}
                                                </span>
                                                {/* Cột Trạng thái ẩn trên điện thoại thì nhãn trạng thái theo xuống đây. */}
                                                <span className="show-below-sm mt-1">{statusBody(row)}</span>
                                            </span>
                                            {row.enroll_source === 'stranger' && <Tag severity="info" value="Từ người lạ" />}
                                            {/* Người duyệt cần biết dữ liệu này từ đâu ra. Hồ sơ do luồng
                                    không chạm tạo chỉ có tên và ngày sinh, và ảnh khuôn mặt lấy
                                    trong một lần quay 60 giây — ít đa dạng hơn hồ sơ nhập tay có
                                    thể bổ sung ảnh nhiều đợt. Biết vậy thì người duyệt sẽ xem kỹ
                                    phần ảnh trước khi bấm duyệt. */}
                                            {row.enroll_source === 'auto' && <Tag severity={row.needs_review ? 'warning' : 'info'} value={row.needs_review ? 'Tự động · chờ bổ sung' : 'Tự động'} />}
                                        </div>
                                    )}
                                />
                                <Column field="image_count" header="Số ảnh" style={{ width: '6rem' }} className="col-hide-md" headerClassName="col-hide-md" />
                                <Column header="Ảnh khuôn mặt" body={previewBody} style={{ width: '13rem' }} className="col-hide-sm" headerClassName="col-hide-sm" />
                                <Column body={actionBody} className="cell-actions" />
                            </DataTable>
                        </div>
                    </TabPanel>
                    <TabPanel header={`Người lạ${nguoiLaCho ? ` (${nguoiLaCho})` : ''}`} leftIcon="pi pi-user-plus mr-2">
                        <StrangerReview onDone={refresh} />
                    </TabPanel>
                </TabView>
            </div>

            {/* Hiện trạng model — số mẫu mỗi người, để biết ai còn ít dữ liệu */}
            <Panel header="Model đang biết những ai" className="shadow-2 mt-3" toggleable>
                {!model ? (
                    <Message severity="warn" text="Không lấy được trạng thái model — kiểm tra AI Server." />
                ) : (
                    <>
                        <div className="flex flex-wrap gap-3 mb-3 text-sm text-600">
                            <span>
                                <b className="text-900">{model.people.length}</b> người
                            </span>
                            <span>
                                <b className="text-900">{model.total_samples}</b> mẫu đặc trưng
                            </span>
                            {/* Kho cũ (FaceNet) có cột "khôi phục từ model đời đầu" vì phần lớn
                                dữ liệu không còn ảnh gốc. Kho ArcFace chỉ nhận vector tính từ
                                ảnh có thật nên con số đó luôn bằng 0; thay bằng ngưỡng nhận
                                diện, thứ thật sự cần nhìn khi chỉnh độ nhạy. */}
                            {model.threshold !== undefined && (
                                <span>
                                    {t('Match threshold')}: <b className="text-900">{model.threshold}</b>
                                </span>
                            )}
                            <span>cập nhật: {model.model_updated_at?.replace('T', ' ') ?? '—'}</span>
                        </div>
                        <div className="grid">
                            {model.people.map((p) => (
                                <div key={p.name} className="col-6 md:col-3">
                                    <div className="surface-50 border-round px-3 py-2 flex justify-content-between align-items-center">
                                        <span className="text-900 text-sm">
                                            {hienTen(p.name, t)}
                                            {laNguoiCu(p.name) && <i className="pi pi-history text-500 ml-1" style={{ fontSize: '0.75rem' }} title="Người cũ — từ người lạ" />}
                                        </span>
                                        <span className="text-500 text-sm">{p.samples}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </Panel>

            <Dialog header={preview ? `${preview.person_code} — ${preview.full_name}` : ''} visible={!!preview} style={{ width: '58rem', maxWidth: '95vw' }} onHide={() => setPreview(null)} dismissableMask>
                {preview && (
                    <div className="flex flex-column gap-3">
                        {preview.face_video_url ? (
                            <video src={preview.face_video_url} controls className="w-full border-round" style={{ maxHeight: '22rem' }} />
                        ) : (
                            <Message severity="info" text="Người này chưa có video quay khuôn mặt (ảnh được tải lên trực tiếp)." />
                        )}
                        <div className="grid">
                            {preview.preview_images.map((url) => (
                                <div key={url} className="col-3 md:col-2">
                                    <img src={url} alt="" className="w-full border-round" style={{ aspectRatio: '1/1', objectFit: 'cover' }} />
                                </div>
                            ))}
                        </div>
                        <div className="text-500 text-sm">Tổng {preview.image_count} ảnh khuôn mặt trong CSDL (hiển thị tối đa 8 ảnh).</div>
                    </div>
                )}
            </Dialog>
        </div>
    );
}
