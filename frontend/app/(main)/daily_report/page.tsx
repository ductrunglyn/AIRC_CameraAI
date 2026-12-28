'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Chips } from 'primereact/chips';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Message } from 'primereact/message';
import { SelectButton } from 'primereact/selectbutton';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { addLocale } from 'primereact/api';

import { api } from '@/modules/admin/api/api';
import { Permissions } from '@/enums/permissions.enums';
import { withPermissions } from '../withPermissions';

/**
 * Báo cáo qua email — gửi tay mail báo cáo xuất hiện bất kỳ lúc nào, ngoài hai lần
 * gửi tự động mỗi ngày (yêu cầu người dùng 21/10/2026): 12:00 buổi sáng (00:00–12:00),
 * 16:30 buổi chiều (12:00–16:30) kèm phần tổng hợp cả ngày (00:00–16:30); và mail
 * THỐNG KÊ TUẦN mỗi Chủ nhật 17:00 (26/10/2026, scripts/weekly-report.js).
 *
 * Backend gọi đúng scripts/daily-report.js mà lịch 16:30 dùng, nên mail gửi tay
 * giống hệt mail tự động. Người nhận mặc định là danh sách nhận báo cáo tự động;
 * sửa ở đây chỉ áp dụng cho lần gửi đó.
 */

addLocale('vi', {
    firstDayOfWeek: 1,
    dayNames: ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'],
    dayNamesShort: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
    dayNamesMin: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
    monthNames: ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'],
    monthNamesShort: ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'],
    today: 'Hôm nay',
    clear: 'Xoá'
});

type Buoi = 'sang' | 'chieu' | 'ngay' | 'tuan';

interface LanGui {
    at: string;
    date: string;
    session?: Buoi;
    by: string;
    ok: boolean;
    to?: string[];
    error?: string;
    subject?: string;
    /** Mail tuần: `date` là Thứ Hai, `week_end` là Chủ nhật. */
    week_end?: string;
}

interface LichGui {
    session: Buoi;
    time: string;
    from?: string;
    to?: string;
    summary?: boolean;
    sentAt: string | null;
    // chỉ mail tuần
    dayName?: string;
    week?: { from: string; to: string; sendOn: string };
    passed?: boolean;
}

interface TrangThai {
    today: string;
    schedule: { enabled: boolean; noon: string; end: string; slots: LichGui[] };
    emailConfigured: boolean;
    recipients: string[];
    recipientsWeekly?: string[];
    sending: boolean;
    history: LanGui[];
}

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const yyyyMmDd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ddMmYyyy = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const gioPhut = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
const thoiDiem = (iso: string) => {
    const d = new Date(iso);
    return `${gioPhut(iso)} · ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const loiTu = (e: any) => e?.response?.data?.message || e?.message || 'Có lỗi xảy ra';
const TEN_BUOI: Record<Buoi, string> = { sang: 'Buổi sáng', chieu: 'Buổi chiều', ngay: 'Cả ngày', tuan: 'Cả tuần' };
const moTaBuoi = (b: Buoi, trua: string, het: string) =>
    b === 'sang'
        ? `Các lượt từ 00:00 đến ${trua}.`
        : b === 'chieu'
        ? `Phần 1: chi tiết ${trua} – ${het}. Phần 2: tổng hợp cả ngày 00:00 – ${het}.`
        : b === 'tuan'
        ? 'Thống kê Thứ Hai – Chủ nhật: số người theo từng ngày, chấm công từng nhân sự (ngày có mặt, giờ đến / về trung bình, tổng thời gian), người lạ quay lại nhiều ngày, theo camera, so với tuần trước.'
        : 'Toàn bộ ngày, 00:00 – 24:00.';
const homQua = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d;
};
/** Thứ Hai của tuần chứa ngày d (tuần Thứ Hai → Chủ nhật). */
const dauTuan = (d: Date) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
};
const congNgay = (d: Date, n: number) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
};
const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
/** "19/10 – 25/10/2026" */
const nhanTuan = (thu2: string, cn: string) => `${dm(thu2)} – ${ddMmYyyy(cn)}`;
const nhanNgayBaoCao = (r: LanGui) => (r.session === 'tuan' && r.week_end ? `Tuần ${nhanTuan(r.date, r.week_end)}` : ddMmYyyy(r.date));

const DailyReportPage = () => {
    const toast = useRef<Toast>(null);
    const [tt, setTt] = useState<TrangThai | null>(null);
    const [ngay, setNgay] = useState<Date>(new Date());
    // Mặc định theo giờ hiện tại: trước trưa là buổi sáng, sau trưa là buổi chiều.
    const [buoi, setBuoi] = useState<Buoi>(() => (new Date().getHours() < 12 ? 'sang' : 'chieu'));
    const [nguoiNhan, setNguoiNhan] = useState<string[]>([]);
    const [dangGui, setDangGui] = useState(false);
    const [dangXem, setDangXem] = useState(false);
    const [banXem, setBanXem] = useState<{ html: string; subject?: string } | null>(null);
    const buoiRef = useRef(buoi);
    buoiRef.current = buoi;

    const tai = useCallback(async (datLaiNguoiNhan = false) => {
        try {
            const d: TrangThai = (await api.get('/reports/daily-email')).data.data;
            setTt(d);
            if (datLaiNguoiNhan) setNguoiNhan(buoiRef.current === 'tuan' ? d.recipientsWeekly ?? d.recipients : d.recipients);
        } catch (e) {
            toast.current?.show({ severity: 'error', summary: 'Không tải được trạng thái', detail: loiTu(e), life: 5000 });
        }
    }, []);

    useEffect(() => {
        tai(true);
    }, [tai]);

    const ngayChon = yyyyMmDd(ngay);
    const laHomNay = tt ? ngayChon === tt.today : true;
    const trua = tt?.schedule.noon ?? '12:00';
    const het = tt?.schedule.end ?? '16:30';
    const laTuan = buoi === 'tuan';
    // Báo cáo tuần: ngày đã chọn chỉ để xác định tuần (Thứ Hai → Chủ nhật chứa nó).
    const thu2 = dauTuan(ngay);
    const tuanChon = nhanTuan(yyyyMmDd(thu2), yyyyMmDd(congNgay(thu2, 6)));
    const laTuanNay = yyyyMmDd(thu2) === yyyyMmDd(dauTuan(new Date()));
    const laTuanTruoc = yyyyMmDd(thu2) === yyyyMmDd(congNgay(dauTuan(new Date()), -7));
    const diaChiSai = nguoiNhan.filter((x) => !EMAIL.test(x));
    // Người nhận mặc định theo loại: mail tuần có thể có danh sách riêng (WEEKLY_REPORT_TO).
    const dsMacDinh = (b: Buoi) => (tt ? (b === 'tuan' ? tt.recipientsWeekly ?? tt.recipients : tt.recipients) : []);
    const giongNhau = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
    const macDinh = tt ? giongNhau(nguoiNhan, dsMacDinh(buoi)) : true;
    const doiBuoi = (b: Buoi) => {
        // Chưa sửa người nhận thì đổi theo danh sách mặc định của loại mới.
        if (tt && giongNhau(nguoiNhan, dsMacDinh(buoi))) setNguoiNhan(dsMacDinh(b));
        setBuoi(b);
    };
    const guiDuoc = Boolean(tt?.emailConfigured) && nguoiNhan.length > 0 && !diaChiSai.length && !dangGui;

    const xemTruoc = async () => {
        setDangXem(true);
        try {
            const d = (await api.get('/reports/daily-email/preview', { params: { date: ngayChon, session: buoi } })).data.data;
            setBanXem({ html: d.html, subject: d.subject });
        } catch (e) {
            toast.current?.show({ severity: 'error', summary: 'Không xem trước được', detail: loiTu(e), life: 6000 });
        } finally {
            setDangXem(false);
        }
    };

    const gui = async () => {
        setDangGui(true);
        try {
            const d = (await api.post('/reports/daily-email/send', { date: ngayChon, session: buoi, to: macDinh ? undefined : nguoiNhan }, { timeout: 5 * 60_000 })).data.data;
            setBanXem(null);
            toast.current?.show({
                severity: 'success',
                summary: 'Đã gửi báo cáo',
                detail: `${d.subject || (laTuan ? `Báo cáo tuần ${tuanChon}` : `Báo cáo ${ddMmYyyy(ngayChon)}`)} — tới ${(d.to || []).join(', ')}`,
                life: 7000
            });
        } catch (e) {
            toast.current?.show({ severity: 'error', summary: 'Gửi không thành công', detail: loiTu(e), life: 8000 });
        } finally {
            setDangGui(false);
            tai();
        }
    };

    const hoiGui = () =>
        confirmDialog({
            header: 'Gửi báo cáo qua email?',
            message: (
                <div className="line-height-3">
                    {laTuan ? (
                        <>
                            Báo cáo <b>thống kê tuần {tuanChon}</b>
                        </>
                    ) : (
                        <>
                            Báo cáo <b>{TEN_BUOI[buoi].toLowerCase()}</b> ngày <b>{ddMmYyyy(ngayChon)}</b>
                        </>
                    )}{' '}
                    sẽ được gửi tới <b>{nguoiNhan.length}</b> người nhận:
                    <div className="mt-1 text-600">{moTaBuoi(buoi, trua, het)}</div>
                    <div className="mt-2 text-600">{nguoiNhan.join(', ')}</div>
                </div>
            ),
            icon: 'pi pi-send',
            acceptLabel: 'Gửi',
            rejectLabel: 'Huỷ',
            accept: gui
        });

    const trangThaiBuoi = (slot: LichGui) => {
        if (!tt?.schedule.enabled) return <Tag value="Đang tắt" style={{ background: 'var(--surface-200)', color: 'var(--text-color-secondary)' }} />;
        if (slot.sentAt) return <Tag severity="success" icon="pi pi-check" value={`Đã gửi lúc ${gioPhut(slot.sentAt)}`} />;
        if (slot.session === 'tuan') {
            return slot.passed ? <Tag severity="warning" value="Chưa gửi được" /> : <Tag severity="info" value={`Sẽ gửi ${slot.dayName} ${slot.week ? dm(slot.week.sendOn) : ''}`} />;
        }
        const [h, m] = slot.time.split(':').map(Number);
        const now = new Date();
        return now.getHours() * 60 + now.getMinutes() < h * 60 + m ? <Tag severity="info" value={`Sẽ gửi lúc ${slot.time}`} /> : <Tag severity="warning" value="Chưa gửi được" />;
    };

    return (
        <div>
            <Toast ref={toast} />
            <ConfirmDialog />

            <div className="page-head">
                <div>
                    <h1 className="page-head-title">Báo cáo qua email</h1>
                    <div className="page-head-count">Ai đã đến, vào những khoảng thời gian nào, kèm ảnh khuôn mặt rõ nét nhất của từng người</div>
                </div>
            </div>

            {tt && !tt.emailConfigured && (
                <Message
                    severity="warn"
                    className="w-full justify-content-start mb-3"
                    text="Chưa cấu hình tài khoản gửi mail. Điền SMTP_USER, SMTP_PASS (mật khẩu ứng dụng Gmail) và DAILY_REPORT_TO trong .tunnel/monitor.env."
                />
            )}

            <div className="grid">
                <div className="col-12 lg:col-7">
                    <div className="card h-full">
                        <h5 className="mt-0 mb-1">Gửi báo cáo ngay</h5>
                        <p className="text-600 mt-0 mb-4">Gửi bất kỳ lúc nào, cho bất kỳ ngày nào — không ảnh hưởng lần gửi tự động.</p>

                        <label className="block font-medium mb-2" htmlFor="ngay-bao-cao">
                            {laTuan ? 'Tuần báo cáo (chọn một ngày bất kỳ trong tuần)' : 'Ngày báo cáo'}
                        </label>
                        <div className="flex flex-wrap align-items-center gap-2 mb-1">
                            <Calendar inputId="ngay-bao-cao" value={ngay} onChange={(e) => e.value && setNgay(e.value as Date)} dateFormat="dd/mm/yy" maxDate={new Date()} showIcon locale="vi" className="w-12rem" />
                            {laTuan ? (
                                <>
                                    <Button label="Tuần này" size="small" text={!laTuanNay} outlined={laTuanNay} onClick={() => setNgay(new Date())} />
                                    <Button label="Tuần trước" size="small" text={!laTuanTruoc} outlined={laTuanTruoc} onClick={() => setNgay(congNgay(dauTuan(new Date()), -1))} />
                                </>
                            ) : (
                                <>
                                    <Button label="Hôm nay" size="small" text={!laHomNay} outlined={laHomNay} onClick={() => setNgay(new Date())} />
                                    <Button label="Hôm qua" size="small" text={ngayChon !== yyyyMmDd(homQua())} outlined={ngayChon === yyyyMmDd(homQua())} onClick={() => setNgay(homQua())} />
                                </>
                            )}
                        </div>
                        {laTuan && <small className="text-600 block">Thứ Hai {tuanChon.replace(' – ', ' – Chủ nhật ')}</small>}
                        <div className="mb-4" />

                        <label className="block font-medium mb-2">Loại báo cáo</label>
                        <SelectButton
                            value={buoi}
                            onChange={(e) => e.value && doiBuoi(e.value)}
                            options={[
                                { label: `Buổi sáng · 00:00–${trua}`, value: 'sang' },
                                { label: `Buổi chiều + tổng hợp · ${trua}–${het}`, value: 'chieu' },
                                { label: 'Cả ngày', value: 'ngay' },
                                { label: 'Thống kê tuần', value: 'tuan' }
                            ]}
                            className="flex flex-wrap"
                            allowEmpty={false}
                        />
                        <small className="text-600 block mt-2 mb-4">
                            {moTaBuoi(buoi, trua, het)}
                            {laTuan ? (laTuanNay ? ' Tuần này: tính đến lúc bấm gửi.' : '') : laHomNay ? ' Hôm nay: tính đến lúc bấm gửi nếu chưa tới giờ kết thúc.' : ''}
                        </small>

                        <label className="block font-medium mb-2" htmlFor="nguoi-nhan">
                            Người nhận
                        </label>
                        <Chips
                            inputId="nguoi-nhan"
                            value={nguoiNhan}
                            onChange={(e) => setNguoiNhan((e.value || []).map((x: string) => x.trim()).filter(Boolean))}
                            separator=","
                            addOnBlur
                            allowDuplicate={false}
                            placeholder={nguoiNhan.length ? '' : 'Nhập email rồi nhấn Enter'}
                            className="w-full"
                            pt={{ container: { className: 'w-full' } }}
                            itemTemplate={(x: string) => <span className={EMAIL.test(x) ? '' : 'text-red-500'}>{x}</span>}
                        />
                        <div className="flex flex-wrap justify-content-between gap-2 mt-1 mb-4">
                            <small className={diaChiSai.length ? 'text-red-500' : 'text-600'}>
                                {diaChiSai.length ? `Địa chỉ không hợp lệ: ${diaChiSai.join(', ')}` : macDinh ? 'Mặc định: danh sách nhận báo cáo tự động. Sửa ở đây chỉ áp dụng cho lần gửi này.' : 'Đã sửa — chỉ áp dụng cho lần gửi này.'}
                            </small>
                            {!macDinh && tt && <Button label="Khôi phục mặc định" link size="small" className="p-0" onClick={() => setNguoiNhan(dsMacDinh(buoi))} />}
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <Button label="Xem trước" icon="pi pi-eye" outlined loading={dangXem} disabled={dangGui} onClick={xemTruoc} />
                            <Button label={dangGui ? 'Đang gửi…' : 'Gửi ngay'} icon="pi pi-send" loading={dangGui} disabled={!guiDuoc} onClick={hoiGui} />
                        </div>
                        {dangGui && <small className="text-600 block mt-2">Đang chọn ảnh rõ nét nhất và gửi — thường mất {laTuan ? '10–40' : '5–20'} giây.</small>}
                    </div>
                </div>

                <div className="col-12 lg:col-5">
                    <div className="card h-full">
                        <h5 className="mt-0 mb-1">Gửi tự động</h5>
                        <p className="text-600 mt-0 mb-3">Hai lần mỗi ngày, và báo cáo thống kê mỗi tuần.</p>
                        {(tt?.schedule.slots ?? []).map((slot) => (
                            <div key={slot.session} className="flex align-items-start justify-content-between gap-2 py-2 border-bottom-1 surface-border">
                                {slot.session === 'tuan' ? (
                                    <div>
                                        <div className="font-medium">
                                            {slot.dayName} {slot.time} · Thống kê tuần
                                        </div>
                                        <small className="text-600">
                                            Thứ Hai 00:00 – {slot.dayName} {slot.time}
                                            {slot.week ? ` · tuần này ${nhanTuan(slot.week.from, slot.week.to)}` : ''}
                                        </small>
                                    </div>
                                ) : (
                                    <div>
                                        <div className="font-medium">
                                            {slot.time} · {TEN_BUOI[slot.session]}
                                        </div>
                                        <small className="text-600">
                                            {slot.from} – {slot.to}
                                            {slot.summary ? ` · kèm tổng hợp cả ngày 00:00 – ${slot.to}` : ''}
                                        </small>
                                    </div>
                                )}
                                <div className="flex-shrink-0">{trangThaiBuoi(slot)}</div>
                            </div>
                        ))}
                        <div className="mb-4" />
                        <div className="font-medium mb-2">Người nhận ({tt?.recipients.length ?? 0})</div>
                        <div className="flex flex-wrap gap-2 mb-3">
                            {(tt?.recipients ?? []).map((x) => (
                                <Tag key={x} value={x} severity="info" className="font-normal" />
                            ))}
                        </div>
                        {tt?.recipientsWeekly && !giongNhau(tt.recipientsWeekly, tt.recipients) && (
                            <>
                                <div className="font-medium mb-2">Riêng báo cáo tuần ({tt.recipientsWeekly.length})</div>
                                <div className="flex flex-wrap gap-2 mb-3">
                                    {tt.recipientsWeekly.map((x) => (
                                        <Tag key={x} value={x} severity="info" className="font-normal" />
                                    ))}
                                </div>
                            </>
                        )}
                        <small className="text-600 line-height-3 block">
                            Đổi danh sách người nhận: sửa <code>DAILY_REPORT_TO</code> trong <code>.tunnel/monitor.env</code> (các địa chỉ cách nhau bằng dấu phẩy). Đổi giờ: <code>DAILY_REPORT_NOON</code>, <code>DAILY_REPORT_END</code>. Báo cáo tuần: <code>WEEKLY_REPORT_DAY</code> (0 = Chủ nhật … 6 = Thứ Bảy), <code>WEEKLY_REPORT_TIME</code>, người nhận riêng <code>WEEKLY_REPORT_TO</code>. Có hiệu lực ngay từ lần gửi sau.
                        </small>
                    </div>
                </div>

                <div className="col-12">
                    <div className="card">
                        <div className="flex justify-content-between align-items-center mb-3">
                            <h5 className="m-0">Lịch sử gửi</h5>
                            <Button icon="pi pi-refresh" rounded text aria-label="Tải lại" tooltip="Tải lại" onClick={() => tai()} />
                        </div>
                        {/* Bảng gọn (26/10/2026): bảng hẹp thì cột phụ ẩn đi và nội dung của
                            chúng theo xuống dưới ô Thời điểm / Kết quả — không cuộn ngang. */}
                        <div className="entity-table-wrap">
                        <DataTable value={tt?.history ?? []} size="small" emptyMessage="Chưa có lần gửi nào">
                            <Column
                                header="Thời điểm"
                                body={(r: LanGui) => (
                                    <div>
                                        <div style={{ whiteSpace: 'nowrap' }}>{thoiDiem(r.at)}</div>
                                        <div className="show-below-md text-sm text-600">
                                            {TEN_BUOI[r.session || 'ngay']} · {nhanNgayBaoCao(r)}
                                        </div>
                                    </div>
                                )}
                            />
                            <Column
                                header="Kết quả"
                                body={(r: LanGui) => (
                                    <div>
                                        {r.ok ? <Tag severity="success" value="Đã gửi" /> : <Tag severity="danger" value="Lỗi" title={r.error} />}
                                        <div className="show-below-sm text-sm text-600" style={{ overflowWrap: 'anywhere' }}>
                                            {r.by === 'tự động' ? 'Tự động' : r.by} → {(r.to || []).join(', ')}
                                        </div>
                                    </div>
                                )}
                            />
                            <Column header="Ngày báo cáo" body={(r: LanGui) => nhanNgayBaoCao(r)} className="col-hide-md" headerClassName="col-hide-md" />
                            <Column header="Buổi" body={(r: LanGui) => TEN_BUOI[r.session || 'ngay']} style={{ whiteSpace: 'nowrap' }} className="col-hide-md" headerClassName="col-hide-md" />
                            <Column header="Người gửi" body={(r: LanGui) => (r.by === 'tự động' ? <Tag value="Tự động" style={{ background: 'var(--surface-200)', color: 'var(--text-color-secondary)' }} /> : r.by)} className="col-hide-sm" headerClassName="col-hide-sm" />
                            <Column header="Người nhận" body={(r: LanGui) => <span className="text-600" style={{ overflowWrap: 'anywhere' }}>{(r.to || []).join(', ')}</span>} className="col-hide-sm" headerClassName="col-hide-sm" />
                        </DataTable>
                        </div>
                    </div>
                </div>
            </div>

            <Dialog
                header={banXem?.subject || 'Xem trước'}
                visible={Boolean(banXem)}
                onHide={() => setBanXem(null)}
                style={{ width: '760px' }}
                breakpoints={{ '800px': '96vw' }}
                maximizable
                contentStyle={{ padding: 0 }}
                footer={
                    <div className="flex flex-wrap justify-content-end gap-2">
                        <Button label="Đóng" text onClick={() => setBanXem(null)} />
                        <Button label="Gửi báo cáo này" icon="pi pi-send" disabled={!guiDuoc} loading={dangGui} onClick={hoiGui} />
                    </div>
                }
            >
                {banXem && <iframe title="Xem trước mail báo cáo" srcDoc={banXem.html} sandbox="" style={{ width: '100%', height: '72vh', border: 0, display: 'block' }} />}
            </Dialog>
        </div>
    );
};

export default withPermissions(DailyReportPage, [Permissions.SEND_DAILY_REPORT]);
