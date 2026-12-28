// File: frontend/app/%28main%29/camera/page.tsx
'use client';
import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import { RadioButton } from 'primereact/radiobutton';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import CameraName from '@/layout/components/CameraName';

interface Camera {
    _id: string;
    camera_code: string;
    camera_name: string;
    ip_address: string;
    port: number;
    connection_string: string;
    location_id: string;
    resolution: string;
    fps: number;
    status: string;
    is_main: boolean;
    created_at: string;
    updated_at: string;
}

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

/** "rtsp://user:matkhau@host:554/…" -> "rtsp://admin:••••••@host:554/…".
 *  Che cả mật khẩu đặt trong tham số (?password=…, &pwd=…) — vài hãng camera
 *  nhận mật khẩu theo kiểu đó. Camera USB (chỉ là số "0", "1") giữ nguyên. */
const anMatKhau = (url?: string | null) =>
    (url ?? '')
        .replace(/(\/\/[^/:@\s]*:)[^@\s/]*@/, '$1••••••@')
        .replace(/([?&](?:password|passwd|pwd|pass)=)[^&#\s]*/gi, '$1••••••');

const CameraPage = () => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();

    // Đổi camera chính ngay tại bảng danh sách.
    //
    // Dùng nút TRÒN chứ không phải ô vuông: cả hệ thống chỉ có đúng một camera
    // chính, mà ô vuông thì gợi ý rằng tích được nhiều cái. Bấm vào là đổi luôn,
    // không có nút Lưu — chọn xong còn phải bấm thêm một nút nữa thì chẳng nhanh
    // hơn việc mở hộp thoại Sửa là bao.
    const setMain = useMutation({
        mutationFn: async (id: string) => axios.put(`${NEXT_PUBLIC_API_BASE_URL}/cameras/${id}`, { is_main: true }),
        onSuccess: () => {
            // Làm mới cả bảng lẫn các ô chọn camera — nhãn MAIN nằm ở cả hai chỗ.
            queryClient.invalidateQueries({ queryKey: ['cameras'] });
        }
    });

    // Camera nào đang quay — hỏi nhanh (probe=false, ~10 ms), cùng khoá với trang
    // Xem Stream nên dùng chung bộ nhớ đệm.
    const dangChayQ = useQuery<{ _id: string; online: boolean | null }[]>({
        queryKey: ['cameras', 'health', 'dang-chay'],
        queryFn: async () => (await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/cameras/health`, { params: { probe: false } })).data.data,
        refetchInterval: 15000
    });
    const dangChay = new Map((dangChayQ.data ?? []).map((c) => [String(c._id), c]));

    const LABEL = `${t('Camera')}`;
    const TITLE = `${t('Camera Management')}`;
    const ENDPOINT = 'cameras';
    const DELETE_IDENTIFIER = 'camera_code';

    const cols = [
        {
            // Ô biểu tượng theo tình trạng CHẠY THẬT lấy từ máy AI, không theo cột
            // status trong CSDL: trước 2/10/2026 cột này đọc status, mà status là
            // nhãn người dùng tự đặt ("Active" cho cả 5 camera) nên ô nào cũng
            // xanh — không phân biệt được 2 camera đang quay với 3 camera đang tắt.
            header: `${t('Running')}`,
            style: { width: '4.5rem' },
            detailBody: (row: Camera) => {
                const h = dangChay.get(row._id);
                if (!dangChayQ.isSuccess || h?.online == null) return t('Unknown');
                return h.online ? t('Recording') : t('Not running');
            },
            body: (row: Camera) => {
                const h = dangChay.get(row._id);
                const live = h?.online === true;
                const chuaRo = !dangChayQ.isSuccess || h?.online == null;
                return (
                    <div
                        className="flex align-items-center justify-content-center border-round"
                        style={{
                            width: 44,
                            height: 44,
                            background: live ? 'var(--green-50, rgba(34,197,94,.12))' : 'var(--surface-200)',
                            color: live ? 'var(--green-600, #16a34a)' : 'var(--text-color-secondary)'
                        }}
                        title={chuaRo ? t('Unknown') : live ? t('Recording') : t('Not running')}
                    >
                        <i className={chuaRo ? 'pi pi-question' : live ? 'pi pi-video' : 'pi pi-power-off'} />
                    </div>
                );
            }
        },
        {
            header: `${t('Main')}`,
            style: { width: '4rem' },
            className: 'text-center',
            detailBody: (row: Camera) => (row.is_main ? t('Yes') : t('No')),
            body: (row: Camera) => (
                <RadioButton
                    checked={!!row.is_main}
                    disabled={setMain.isPending || !!row.is_main}
                    onChange={() => setMain.mutate(row._id)}
                    tooltip={t('Set as the main camera: greets by voice, and is the default view everywhere')}
                    tooltipOptions={{ position: 'top' }}
                />
            )
        },
        // Bảng gọn (26/10/2026): còn Đang chạy · Chính · Tên (mã ngay dưới) · Địa
        // điểm · Trạng thái. IP, cổng, URL, độ phân giải, FPS và ngày tạo/cập nhật
        // chỉ là thông số kết nối — chuyển vào hộp chi tiết khi bấm vào dòng.
        // Trước đó bảng 14 cột, phải cuộn ngang ~540 px ngay cả trên màn 1440.
        { field: 'camera_code', header: `${t('Code')}`, detailOnly: true },
        {
            field: 'camera_name',
            header: `${t('Name')}`,
            sortable: true,
            // Nhãn "Main" đi kèm ngay cạnh tên, không tách thành cột riêng: camera
            // chính xuất hiện ở rất nhiều trang, gắn vào tên thì chỗ nào hiện tên
            // là chỗ đó thấy được, khỏi phải nhớ cột nào.
            body: (row: Camera) => (
                <div>
                    <CameraName name={row.camera_name} isMain={row.is_main} />
                    <div className="text-sm" style={{ color: 'var(--text-color-secondary)' }}>
                        {row.camera_code}
                        {/* Cột Địa điểm ẩn khi bảng hẹp thì địa điểm theo xuống đây. */}
                        {(row as any).location_display && <span className="show-below-md-inline"> · {(row as any).location_display}</span>}
                    </div>
                </div>
            ),
            detailBody: (row: Camera) => <CameraName name={row.camera_name} isMain={row.is_main} />
        },
        {
            field: 'ip_address',
            header: `${t('IP Address')}`,
            detailOnly: true,
            // Camera USB không có IP thật: 127.0.0.x chỉ là địa chỉ đặt cho có, vì
            // ô IP bắt buộc. Ghi rõ để khỏi tưởng là dữ liệu sai.
            body: (row: Camera) =>
                /^\d+$/.test(String(row.connection_string ?? '').trim()) ? (
                    <span title={row.ip_address}>{t('USB (plugged into the iMac)')}</span>
                ) : (
                    row.ip_address
                )
        },
        { field: 'port', header: `${t('Port')}`, detailOnly: true },
        {
            field: 'connection_string',
            header: `${t('URL String')}`,
            detailOnly: true,
            // Che mật khẩu khi HIỂN THỊ. Trước 2/10/2026 cột này in nguyên
            // "rtsp://admin:<mật khẩu>@…" cho bất kỳ ai xem được danh sách. Dữ liệu
            // gốc giữ nguyên — trang Xem Stream và hộp ghi danh cần URL đầy đủ để
            // mở camera — chỉ chữ trên màn hình bị che.
            body: (row: Camera) => <span style={{ wordBreak: 'break-all' }}>{anMatKhau(row.connection_string)}</span>
        },
        { field: 'location_display', header: `${t('Location')}`, hideBelow: 'md' as const },
        { field: 'resolution', header: `${t('Resolution')}`, detailOnly: true },
        { field: 'fps', header: `${t('FPS')}`, detailOnly: true },
        { field: 'status', header: `${t('Status')}`, sortable: true, style: { width: '7rem' }, hideBelow: 'sm' as const, body: (row: Camera) => (row.status ? t(row.status) : '') }
    ];

    const statusOptions = [
        { label: `${t('Active')}`, value: 'Active' },
        { label: `${t('Offline')}`, value: 'Offline' },
        { label: `${t('Maintenance')}`, value: 'Maintenance' },
        { label: `${t('Error')}`, value: 'Error' }
    ];
    const fields = [
        { key: 'camera_code' as keyof Camera, label: `${t('Camera Code')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'] , autoGenerated: true },
        { key: 'camera_name' as keyof Camera, label: `${t('Camera Name')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'], required: true },
        { key: 'ip_address' as keyof Camera, label: `${t('IP Address')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'], required: true },
        { key: 'port' as keyof Camera, label: `${t('Port')}`, type: 'text', subtype: 'number', searchClassNames: ['col-6'], saveClassNames: ['col-4'], required: true },
        {
            key: 'connection_string' as keyof Camera,
            label: `${t('URL String')}`,
            type: 'text',
            searchClassNames: ['col-6'],
            saveClassNames: ['col-4'],
            required: true,
            customCheckFunc: async (value: string) => {
                try {
                    const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/check-connection?url=${encodeURIComponent(value)}`);
                    const result = await res.json();
                    return result.data.status !== "error";
                } catch {
                    return false;
                }
            }
        },
        { key: 'resolution' as keyof Camera, label: `${t('Resolution')}`, type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'fps' as keyof Camera, label: `${t('FPS')}`, type: 'text', subtype: 'number', searchClassNames: ['col-6'], saveClassNames: ['col-4'] },
        { key: 'status' as keyof Camera, label: `${t('Status')}`, type: 'dropdown', options: statusOptions, searchClassNames: ['col-6'], saveClassNames: ['col-4'], required: true },
        { key: 'location_id' as keyof Camera, label: `${t('Location')}`, type: 'foreignkey', searchClassNames: ['col-12'], saveClassNames: ['col-4'], endpoint: 'locations', displayField: 'location_display', required: true },
        {
            key: 'is_main' as keyof Camera,
            label: `${t('Main camera')}`,
            type: 'checkbox',
            saveClassNames: ['col-12'],
            tooltip: 'Main camera — greets people by voice, is the default source of the live view and of automatic enrollment. Only one camera can be main.'
        }
    ];
    return (
        <EntityPageTemplate<Camera>
            label={LABEL}
            title={TITLE}
            cols={cols}
            fields={fields}
            endpoint={ENDPOINT}
            deleteIdentifier={DELETE_IDENTIFIER}
            foreignKeys={[
                {
                    key: 'location_id',
                    endpoint: 'locations',
                    displayField: 'location_display'
                }
            ]}
            compact
            detailTitle={(r) => r.camera_name}
        />
    );
};

export default CameraPage;
