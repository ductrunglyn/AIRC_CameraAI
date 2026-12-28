'use client';
import { useEffect, useState } from 'react';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { useTranslation } from 'react-i18next';
import { Image } from 'primereact/image';
import { SelectButton } from 'primereact/selectbutton';
import { format } from 'date-fns';
import GroupedView from './GroupedView';
import { PersonAppearance, formatDuration, tenHienThi, laNguoiLa, TheHanhVi, NutXemVideo, XemVideoDialog } from './shared';

/** Lịch sử xuất hiện, hai cách xem:
 *
 *  - THEO NGƯỜI (mặc định): mỗi người một dòng — người quen theo hồ sơ, người lạ
 *    theo nhãn khuôn mặt mà máy AI giữ lâu dài. Bấm vào dòng để xem từng lượt.
 *  - TỪNG LƯỢT: bảng cũ, mỗi lượt một dòng, kèm thêm/sửa/xoá và truy vấn nâng cao.
 *
 *  Chọn lần trước được nhớ trong trình duyệt. */
const CHE_DO_KEY = 'smartcamera.appearances.view';
type CheDo = 'nguoi' | 'luot';

const LABEL = 'Person Appearance';
const TITLE = 'Person Appearances';
const ENDPOINT = 'person-appearances';
const DELETE_IDENTIFIER = 'person_id';

const PersonAppearancePage = () => {
    const { t } = useTranslation();
    const [cheDo, setCheDo] = useState<CheDo>('nguoi');
    const [dangXem, setDangXem] = useState<PersonAppearance | null>(null);

    useEffect(() => {
        try {
            const luu = localStorage.getItem(CHE_DO_KEY);
            if (luu === 'nguoi' || luu === 'luot') setCheDo(luu);
        } catch {}
    }, []);

    const doiCheDo = (v: CheDo) => {
        setCheDo(v);
        try {
            localStorage.setItem(CHE_DO_KEY, v);
        } catch {}
    };

    const nutCheDo = (
        <SelectButton
            value={cheDo}
            onChange={(e) => e.value && doiCheDo(e.value)}
            options={[
                { label: t('By person'), value: 'nguoi', icon: 'pi pi-users' },
                { label: t('Each appearance'), value: 'luot', icon: 'pi pi-list' }
            ]}
            itemTemplate={(o) => (
                <span className="flex align-items-center gap-2 text-sm">
                    <i className={o.icon} />
                    {o.label}
                </span>
            )}
            allowEmpty={false}
        />
    );

    if (cheDo === 'nguoi') return <GroupedView cheDo={nutCheDo} />;

    // Ô khuôn mặt: MỘT cột ảnh duy nhất, và nó là KHUÔN MẶT đã cắt. Ảnh toàn khung
    // chỉ là dự phòng cho bản ghi CŨ từ trước khi có phần cắt mặt — để vuông và mờ
    // đi để phân biệt ngay với ảnh mặt thật (bo tròn, rõ nét).
    const oMat = (row: PersonAppearance) => {
        const faces = row.face_image_urls ?? [];
        const ten = tenHienThi(row, t);
        if (faces.length) {
            return (
                <div className="flex align-items-center gap-1 flex-wrap">
                    {faces.map((url, i) => (
                        <Image
                            key={url + i}
                            src={url}
                            alt={ten}
                            imageStyle={{ width: '46px', height: '46px', objectFit: 'cover', borderRadius: '50%', border: '2px solid var(--surface-border)' }}
                            preview
                        />
                    ))}
                </div>
            );
        }
        if (row.capture_image_url) {
            return (
                <span title={t('Full frame (older record, face not cropped)') as string}>
                    <Image src={row.capture_image_url} alt={ten} imageStyle={{ width: '46px', height: '46px', objectFit: 'cover', borderRadius: '6px', opacity: 0.55 }} preview />
                </span>
            );
        }
        return (
            <div className="surface-200 border-round flex align-items-center justify-content-center" style={{ width: '46px', height: '46px' }}>
                <i className="pi pi-user text-500" />
            </div>
        );
    };

    /** "MÃ - Tên chức vụ" -> chỉ cần phần tên. Máy chủ tra theo hồ sơ HIỆN TẠI,
     *  nên sửa chức vụ là trang này đổi theo. */
    const chucVu = (row: PersonAppearance) => {
        const d = row.person_info?.position_display || '';
        const nice = d.includes(' - ') ? d.split(' - ')[1] : d;
        return nice && nice !== 'Unknown' ? nice : '';
    };

    const cols = [
        {
            header: `${t('Faces')}`,
            style: { width: '4.5rem' },
            // Bảng gọn (26/10/2026): trong bảng chỉ MỘT khuôn mặt kèm "+N"; đủ cả
            // trong hộp chi tiết (bấm vào dòng).
            body: (row: PersonAppearance) => {
                const faces = row.face_image_urls ?? [];
                if (faces.length > 1) {
                    return (
                        <div className="flex align-items-center gap-1">
                            <Image src={faces[0]} alt={tenHienThi(row, t)} imageStyle={{ width: '46px', height: '46px', objectFit: 'cover', borderRadius: '50%', border: '2px solid var(--surface-border)' }} preview />
                            <span className="text-500 text-xs">+{faces.length - 1}</span>
                        </div>
                    );
                }
                return oMat(row);
            },
            detailBody: (row: PersonAppearance) => oMat(row)
        },
        {
            header: `${t('Person')}`,
            sortable: false,
            body: (row: PersonAppearance) => {
                // Người lạ tô khác đi để mắt lướt qua là phân biệt được ngay ai đã
                // nhận ra, ai chưa; hiện nhãn theo khuôn mặt ("Người lạ 14"). Mã và
                // chức vụ đi kèm ngay dưới tên — chức vụ thôi là một cột riêng.
                const unknown = laNguoiLa(row);
                const code = row.person_info?.person_code;
                const cv = chucVu(row);
                const phu = [!unknown ? code : null, cv].filter(Boolean).join(' · ');
                return (
                    <div className="flex flex-column">
                        <span className={unknown ? 'text-500 font-italic' : 'text-900 font-medium'}>{tenHienThi(row, t)}</span>
                        {phu && <span className="text-500 text-sm">{phu}</span>}
                    </div>
                );
            }
        },
        {
            field: 'person_info.position_display',
            header: `${t('Position')}`,
            detailOnly: true,
            body: (row: PersonAppearance) => chucVu(row) || (laNguoiLa(row) ? '' : <span className="text-500 font-italic">{t('Not set')}</span>)
        },
        {
            header: `${t('Start Time')}`,
            style: { width: '7rem' },
            body: (row: PersonAppearance) => {
                const raw = row.appearances?.start_time;
                const d = raw ? new Date(raw) : null;
                if (!d || isNaN(d.getTime())) return <span className="text-400">--</span>;
                return (
                    <div className="flex flex-column">
                        <span className="text-900">{format(d, 'HH:mm:ss')}</span>
                        <span className="text-500 text-sm">{format(d, 'dd/MM/yyyy')}</span>
                    </div>
                );
            }
        },
        {
            header: `${t('Duration')}`,
            style: { width: '7rem' },
            hideBelow: 'md' as const,
            body: (row: PersonAppearance) => {
                const s = row.appearances?.start_time;
                const e = row.appearances?.end_time;
                if (!s || !e) return <span className="text-400">--</span>;
                const ms = new Date(e).getTime() - new Date(s).getTime();
                if (isNaN(ms)) return <span className="text-400">--</span>;
                return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDuration(ms, t)}</span>;
            }
        },
        {
            header: `${t('Camera')}`,
            hideBelow: 'lg' as const,
            body: (row: PersonAppearance) =>
                row.camera?.camera_code ? (
                    <div className="flex flex-column">
                        <span>{row.camera.camera_code}</span>
                        {row.camera.location_name && <span className="text-500 text-sm">{row.camera.location_name}</span>}
                    </div>
                ) : (
                    <span className="text-400">--</span>
                )
        },
        {
            header: `${t('Behaviors')}`,
            hideBelow: 'sm' as const,
            body: (row: PersonAppearance) => <TheHanhVi list={row.appearances?.behaviors} />
        }
    ];
    const fields = [
        { key: 'video_id' as keyof PersonAppearance, label: `${t('Video Code')}`, type: 'text', searchClassNames: ['col-12', 'md:col-6'], saveClassNames: ['col-12', 'md:col-6'] },
        {
            key: 'person_id' as keyof PersonAppearance,
            label: `${t('Person')}`,
            type: 'foreignkey',
            searchClassNames: ['col-12', 'md:col-6'],
            saveClassNames: ['col-12', 'md:col-6'],
            endpoint: 'people',
            displayField: 'person_display'
        }
    ];

    return (
        <>
            <XemVideoDialog row={dangXem} onHide={() => setDangXem(null)} />
            <EntityPageTemplate<PersonAppearance>
                label={LABEL}
                title={TITLE}
                cols={cols}
                fields={fields}
                endpoint={ENDPOINT}
                deleteIdentifier={DELETE_IDENTIFIER}
                foreignKeys={[{ key: 'person_id', endpoint: 'people', displayField: 'person_display' }]}
                headerExtra={nutCheDo}
                compact
                detailTitle={(r) => tenHienThi(r, t)}
                // Nút xem video nằm cùng cột thao tác, là một biểu tượng tròn nhỏ —
                // giống nút xem ở trang Danh sách video.
                customActions={{
                    mode: 'add',
                    buttons: [
                        (row: PersonAppearance) => (
                            <NutXemVideo
                                key="watch"
                                row={row}
                                onXem={setDangXem}
                                menuItem={{ label: row.video?.video_url ? t('Watch video') : t('No video yet'), icon: 'pi pi-video', disabled: !row.video?.video_url, command: () => setDangXem(row) }}
                            />
                        )
                    ]
                }}
            />
        </>
    );
};

export default PersonAppearancePage;
