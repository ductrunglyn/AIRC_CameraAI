'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Tag } from 'primereact/tag';
import { format } from 'date-fns';
import { tenHanhVi } from '@/modules/behavior/tenHanhVi';
import { MenuItem } from 'primereact/menuitem';
import { hienTen } from '@/modules/people/tenNguoi';

/** Một LƯỢT xuất hiện, đúng hình dạng máy chủ trả về.
 *
 *  CẨN THẬN VỚI HÌNH DẠNG DỮ LIỆU. Bản trước của trang này viết theo một cấu
 *  trúc không tồn tại: `appearances[0]` và `capture_image_ids[]`. Thực tế máy chủ
 *  trả về `appearances` là MỘT OBJECT và `capture_image_url` là MỘT CHUỖI. Đọc
 *  `.length` của undefined làm đổ cả trang — lý do trang này từng bị gỡ khỏi menu.
 *  Đối chiếu bằng:
 *      curl 'http://127.0.0.1:8081/api/person-appearances?limit=1' */
export interface PersonAppearance {
    _id: string;
    video_id: string;
    person_id: string;
    capture_image_url?: string;
    face_image_urls?: string[];
    display_name?: string | null;
    updated_at: string;
    created_at: string;
    person_info?: {
        person_code?: string;
        full_name?: string;
        position_display?: string;
        latest_image_version?: number;
    };
    appearances?: {
        start_time?: string;
        end_time?: string;
        behaviors?: { behavior_name?: string; severity?: { level?: number; severity_name?: string } }[];
    };
    /** Video chứa lượt xuất hiện này. offset_seconds = người đó xuất hiện ở giây
     *  thứ mấy của video, để mở video đúng đoạn đó. */
    video?: { video_code?: string; video_url?: string | null; offset_seconds?: number; duration_seconds?: number | null } | null;
    camera?: { camera_code?: string | null; camera_name?: string | null; location_name?: string | null } | null;
}

/** "2 giây", "1 phút 5 giây", "2 giờ 3 phút" — dễ đọc hơn "65 sec(s)". */
export const formatDuration = (ms: number, t: (k: string) => string) => {
    const total = Math.max(0, Math.round(ms / 1000));
    if (total < 60) return `${total} ${t('sec')}`;
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h) return m ? `${h} ${t('hr')} ${m} ${t('min')}` : `${h} ${t('hr')}`;
    return s ? `${m} ${t('min')} ${s} ${t('sec')}` : `${m} ${t('min')}`;
};

/** "Stranger 2" -> "Người lạ 2". Trả về null nếu không phải nhãn theo vết.
 *
 *  Phía AI cấp nhãn KHÔNG DẤU vì nhãn đó còn được vẽ thẳng lên khung hình bằng
 *  cv2.putText — hàm này không dựng được chữ Unicode. Việt hoá nằm ở đây. */
export const doiNhanNguoiLa = (display_name: string | null | undefined, t: (k: string) => string) => {
    if (!display_name || display_name === 'Unknown') return null;
    const m = /^Stranger\s+(\d+)$/.exec(display_name);
    return m ? `${t('Stranger')} ${m[1]}` : display_name;
};

export const laNguoiLa = (row: PersonAppearance) => {
    const name = row.person_info?.full_name;
    return !name || name === 'Unknown' || row.person_info?.person_code === 'UNKNOWN';
};

export const tenHienThi = (row: PersonAppearance, t: (k: string) => string) =>
    laNguoiLa(row) ? doiNhanNguoiLa(row.display_name, t) ?? t('Unknown person') : hienTen(row.person_info?.full_name, t);

/** Hành vi, tô màu theo mức nghiêm trọng — để mức cao đập vào mắt trước khi kịp
 *  đọc chữ. */
export const TheHanhVi = ({ list }: { list?: { behavior_name?: string; level?: number; severity?: { level?: number } }[] }) => {
    const { t, i18n } = useTranslation();
    if (!list?.length) return <span className="text-400">--</span>;
    return (
        <div className="flex flex-wrap gap-1">
            {list.map((b, i) => {
                const level = b?.level ?? b?.severity?.level ?? 0;
                const severity = level >= 4 ? 'danger' : level >= 3 ? 'warning' : level >= 2 ? 'info' : 'success';
                return <Tag key={i} value={tenHanhVi(b?.behavior_name, i18n.resolvedLanguage ?? i18n.language) || t('Unknown')} severity={severity} />;
            })}
        </div>
    );
};

/** Nút xem video: chỉ một biểu tượng tròn, giống nút xem ở trang Danh sách video.
 *  Nút chữ "Xem video" viền xanh trước đây to ngang cả cột tên người. */
// `menuItem` không dùng ở đây: EntityTable đọc nó để dựng menu "⋯" trên điện thoại.
export const NutXemVideo = ({ row, onXem }: { row: PersonAppearance; onXem: (row: PersonAppearance) => void; menuItem?: MenuItem }) => {
    const { t } = useTranslation();
    if (!row.video?.video_url) {
        // Video chưa lên xong (đang chờ tải) hoặc đã bị dọn khỏi kho.
        return <Button icon="pi pi-video" rounded text disabled tooltip={t('No video yet')} tooltipOptions={{ position: 'top', showOnDisabled: true }} />;
    }
    return (
        <Button
            icon="pi pi-video"
            rounded
            text
            aria-label={t('Watch video')}
            tooltip={`${t('Watch video')}${row.video.video_code ? ` · ${row.video.video_code}` : ''}`}
            tooltipOptions={{ position: 'top' }}
            onClick={(e) => {
                e.stopPropagation();
                onXem(row);
            }}
        />
    );
};

/** Hộp xem video, mở ĐÚNG ĐOẠN người này xuất hiện. */
export const XemVideoDialog = ({ row, onHide }: { row: PersonAppearance | null; onHide: () => void }) => {
    const { t } = useTranslation();
    // Bản web của video ngắn bất thường so với thời lượng quay = Cloudinary còn
    // đang chuyển đổi (video cũ, trước khi có chuyển đổi sẵn lúc tải lên).
    const [dangChuanBi, setDangChuanBi] = useState(false);

    const giay = row?.video?.offset_seconds ?? 0;
    const mocXuatHien = row?.appearances?.start_time ? new Date(row.appearances.start_time) : null;

    /** Tua tới lúc người này xuất hiện.
     *
     *  offset_seconds tính theo ĐỒNG HỒ THẬT. Video ghi trước 30/9/2026 phát nhanh
     *  hơn thật (khai 10 khung/giây mà chỉ quay được 6–7), nên phải quy đổi theo tỉ
     *  lệ độ dài file / thời lượng quay. Video mới khai đúng tốc độ nên tỉ lệ ≈ 1.
     *  Không dùng "#t=" trong đường dẫn: mốc đó tính theo đồng hồ, với video cũ nó
     *  vượt quá độ dài file và trình duyệt lặng lẽ phát từ đầu. */
    const tuaToiLucXuatHien = (v: HTMLVideoElement) => {
        const dai = v.duration;
        const thuc = row?.video?.duration_seconds ?? null;
        if (!isFinite(dai) || dai <= 0) return;
        const tiLe = thuc && thuc > 0 ? dai / thuc : 1;
        setDangChuanBi(tiLe < 0.3);
        if (giay > 0) v.currentTime = Math.min(giay * Math.min(tiLe, 1.2), Math.max(0, dai - 0.2));
    };

    return (
        <Dialog
            header={row ? `${tenHienThi(row, t)}${row.video?.video_code ? ` · ${row.video.video_code}` : ''}` : ''}
            visible={!!row}
            onHide={() => {
                setDangChuanBi(false);
                onHide();
            }}
            style={{ width: '56rem', maxWidth: '95vw' }}
            dismissableMask
        >
            {row?.video?.video_url && (
                <>
                    <video
                        key={row._id}
                        src={row.video.video_url}
                        controls
                        autoPlay
                        playsInline
                        onLoadedMetadata={(e) => tuaToiLucXuatHien(e.currentTarget)}
                        style={{ width: '100%', maxHeight: '70vh', background: '#000', borderRadius: 6 }}
                    />
                    {giay > 0 && mocXuatHien && (
                        <div className="text-500 text-sm mt-2">
                            <i className="pi pi-clock mr-1" style={{ fontSize: '0.8rem' }} />
                            {t('Starts where this person appears')} ({format(mocXuatHien, 'HH:mm:ss')})
                        </div>
                    )}
                    {dangChuanBi && (
                        <div className="text-orange-500 text-sm mt-1">
                            <i className="pi pi-info-circle mr-1" style={{ fontSize: '0.8rem' }} />
                            {t('Video is still being prepared, reopen in a few minutes to watch in full')}
                        </div>
                    )}
                </>
            )}
        </Dialog>
    );
};
