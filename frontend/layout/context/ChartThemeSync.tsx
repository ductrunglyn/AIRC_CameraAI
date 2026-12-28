'use client';

/** Cho Chart.js vẽ chữ và lưới theo đúng chủ đề đang dùng.
 *
 *  VÌ SAO CẦN: Chart.js không biết gì về biến CSS. Mặc định nó vẽ nhãn trục,
 *  chú giải và lưới bằng màu xám đậm cố định (#666) — hợp với nền trắng, gần như
 *  vô hình trên nền tối. Đây là phần lớn hiện tượng "chữ tối trên nền tối" ở
 *  trang chủ, vì trang đó gần như toàn biểu đồ.
 *
 *  Đặt ở bố cục của nhóm (main) nên MỌI biểu đồ trong khu quản trị đều theo,
 *  không phải nhớ khai màu ở từng trang — thứ chắc chắn sẽ bị quên ở trang thêm
 *  sau này. KHÔNG đặt ở bố cục gốc: trang giới thiệu và trang đăng nhập không có
 *  biểu đồ nào, đặt ở đó chỉ kéo thêm ~200KB chart.js vào trang công khai.
 */

import { useContext, useEffect } from 'react';
import { Chart as ChartJS } from 'chart.js';
import { LayoutContext } from './layoutcontext';

/** Đọc màu từ biến CSS của bộ chủ đề rồi áp vào Chart.js. */
function applyChartTheme() {
    // Đọc thẳng từ biến CSS mà bộ chủ đề vừa áp, thay vì tự đoán theo
    // colorScheme — đổi sang bất kỳ bộ nào trong 32 bộ cũng khớp.
    const css = getComputedStyle(document.documentElement);
    const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;

    const text = read('--text-color', '#495057');
    const muted = read('--text-color-secondary', '#6c757d');
    const border = read('--surface-border', 'rgba(160,160,160,.3)');

    // Hai khoá gốc này luôn tồn tại và tự lan xuống mọi thành phần con của biểu
    // đồ, nên gán thẳng được.
    ChartJS.defaults.color = muted;
    ChartJS.defaults.borderColor = border;

    // PHẢI đi qua defaults.set(), KHÔNG gán thẳng
    // `defaults.plugins.legend.labels.color`.
    //
    // Từ Chart.js 4, `import { Chart } from 'chart.js'` KHÔNG đăng ký sẵn các
    // plugin dựng sẵn; nhánh `defaults.plugins.legend` và `defaults.plugins.tooltip`
    // chỉ hình thành khi plugin được đăng ký, mà việc đó do 'chart.js/auto' làm —
    // và 'chart.js/auto' chỉ được nạp khi có trang thật sự vẽ biểu đồ. Nếu hàm này
    // chạy trước đó thì hai nhánh kia còn là undefined, và gán thẳng sẽ ném
    // TypeError. Lỗi ném trong useEffect sẽ nổi lên ranh giới lỗi của Next.js,
    // biến thành "Application error: a client-side exception has occurred" và làm
    // TRẮNG cả trang — không riêng biểu đồ.
    //
    // defaults.set() tự tạo nhánh còn thiếu, nên đúng ở cả hai thứ tự nạp.
    ChartJS.defaults.set('plugins.legend.labels', { color: text });
    ChartJS.defaults.set('plugins.tooltip', { titleColor: text, bodyColor: muted });
}

export default function ChartThemeSync() {
    const { layoutConfig } = useContext(LayoutContext);

    useEffect(() => {
        applyChartTheme();

        // Chạy lại sau một nhịp: thẻ <link> chủ đề nạp không đồng bộ, đọc ngay lúc
        // này có thể vẫn còn là giá trị của chủ đề cũ.
        const t = setTimeout(applyChartTheme, 300);
        return () => clearTimeout(t);
    }, [layoutConfig?.theme, layoutConfig?.colorScheme]);

    return null;
}
