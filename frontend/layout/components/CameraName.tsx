'use client';
import { useTranslation } from 'react-i18next';

/**
 * Tên camera kèm nhãn "Main" nếu đó là camera chính.
 *
 * VÌ SAO TÁCH RA MỘT THÀNH PHẦN DÙNG CHUNG
 * Camera chính có ý nghĩa khác hẳn các camera còn lại: nó là camera phát tiếng
 * chào, là nguồn mặc định của trang xem trực tiếp và của luồng ghi danh tự động.
 * Tên camera thì xuất hiện ở rất nhiều trang — danh sách camera, ô lọc, video,
 * lịch sử xuất hiện, trang tự động. Viết nhãn này ở từng trang thì sớm muộn cũng
 * có trang quên, và người dùng lại không biết mình đang xem camera nào.
 */
const CameraName = ({ name, isMain, className }: { name?: string | null; isMain?: boolean; className?: string }) => {
    const { t } = useTranslation();
    return (
        <span className={`inline-flex align-items-center gap-2 ${className ?? ''}`}>
            <span>{name ?? ''}</span>
            {isMain && (
                <span
                    className="border-round-sm px-2 font-semibold"
                    style={{
                        fontSize: '.7rem',
                        letterSpacing: '.03em',
                        lineHeight: '1.45',
                        // Dùng màu nhấn của giao diện chứ không viết cứng mã màu:
                        // giao diện đổi tông (sáng/tối, đổi chủ đề) thì nhãn đi theo.
                        background: 'var(--primary-color)',
                        color: 'var(--primary-color-text)'
                    }}
                    title={t('Main camera of the system')}
                >
                    {t('MAIN')}
                </span>
            )}
        </span>
    );
};

export default CameraName;
