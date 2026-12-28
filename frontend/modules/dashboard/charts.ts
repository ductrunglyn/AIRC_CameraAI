/**
 * Bảng màu, hàm tổng hợp số liệu và cấu hình cho các biểu đồ của trang Tổng quan.
 *
 * Tách khỏi app/(main)/page.tsx để trang đó chỉ còn lo phần bố cục và lấy dữ liệu.
 * Mọi số liệu ở đây đều suy ra từ dữ liệu đã tải sẵn (personSeries / sevSeries /
 * cameras) — không gọi thêm API nào.
 */

import type { ChartData, ChartOptions } from 'chart.js';
import { hienTen } from '@/modules/people/tenNguoi';

/* ===================== Bảng màu dùng chung ===================== */
export const PERSON_PALETTE = ['#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#06B6D4', '#8B5CF6', '#84CC16'];

export const SEVERITY_META: Record<number, { label: string; color: string }> = {
    0: { label: 'Very Low', color: '#22C55E' },
    1: { label: 'Low', color: '#3B82F6' },
    2: { label: 'Moderate', color: '#F59E0B' },
    3: { label: 'High', color: '#EF4444' },
    4: { label: 'Critical', color: '#A855F7' }
};

export const CAMERA_STATUS_COLORS: Record<string, string> = {
    Active: '#22C55E',
    Offline: '#F97316',
    Maintenance: '#06B6D4',
    Error: '#A855F7'
};

export function hexToRgba(hex: string, alpha = 1) {
    const m = hex.replace('#', '');
    const bigint = parseInt(m, 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* ===================== Kiểu dữ liệu ===================== */
type Point = { bucket: string; count: number };
type NamedSeries = { name: string; data: Point[] };
type LevelSeries = { level: number; data: Point[] };

/* ===================== Tổng hợp số liệu ===================== */

/** Cộng tất cả các chuỗi lại thành một con số duy nhất. */
export function grandTotal(series: { data: Point[] }[] | undefined | null): number {
    if (!Array.isArray(series)) return 0;
    return series.reduce((acc, s) => acc + (s.data ?? []).reduce((a, p) => a + Number(p.count ?? 0), 0), 0);
}

/** Tổng theo từng mốc thời gian, trả về đúng thứ tự `buckets` truyền vào. */
export function totalsByBucket(series: { data: Point[] }[] | undefined | null, buckets: string[]): number[] {
    if (!Array.isArray(series)) return buckets.map(() => 0);
    return buckets.map((b) => series.reduce((acc, s) => acc + Number(s.data?.find((p) => p.bucket === b)?.count ?? 0), 0));
}

/** Xếp hạng người theo tổng số lượt xuất hiện, nhiều nhất lên đầu. */
/** Nhãn người lạ do máy AI gán theo khuôn mặt ("Stranger 14"). */
const STRANGER_RE = /^Stranger\s+(\d+)$/;

/** Tên này là người lạ (có nhãn hoặc không) chứ không phải người quen. */
export function laNguoiLa(name: string | null | undefined): boolean {
    return !name || name === 'Unknown' || name === 'Guest' || STRANGER_RE.test(name);
}

/** "Stranger 14" -> "Người lạ 14"; "Unknown" -> "Người lạ"; người quen giữ nguyên. */
export function tenHienThi(name: string, t: (k: string) => string): string {
    const m = STRANGER_RE.exec(name ?? '');
    if (m) return `${t('Stranger')} ${m[1]}`;
    return laNguoiLa(name) ? t('Unknown person') : hienTen(name, t);
}

/** Gộp mọi chuỗi người lạ thành MỘT chuỗi mang tên `label`.
 *
 *  Từ 2/10/2026 báo cáo tách người lạ theo nhãn khuôn mặt (Stranger 14, 17…) để
 *  bảng xếp hạng nói được AI là ai. Nhưng trên biểu đồ chồng cột theo thời gian
 *  thì hai chục người lạ là hai chục màu trong chú thích — đọc không nổi. Ở đó
 *  gộp lại thành một cột "Người lạ" như trước. */
export function gopNguoiLa<S extends NamedSeries>(series: S[] | undefined | null, label: string): S[] {
    if (!Array.isArray(series)) return [];
    const quen = series.filter((s) => !laNguoiLa(s.name));
    const la = series.filter((s) => laNguoiLa(s.name));
    if (!la.length) return quen;
    const tong = new Map<string, number>();
    for (const s of la) for (const p of s.data ?? []) tong.set(p.bucket, (tong.get(p.bucket) ?? 0) + Number(p.count ?? 0));
    const gop = { ...la[0], name: label, data: [...tong.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([bucket, count]) => ({ bucket, count })) } as S;
    return [...quen, gop];
}

export function rankByTotal(series: NamedSeries[] | undefined | null, limit = 6): { name: string; total: number }[] {
    if (!Array.isArray(series)) return [];
    return series
        .map((s) => ({ name: s.name, total: (s.data ?? []).reduce((a, p) => a + Number(p.count ?? 0), 0) }))
        .filter((x) => x.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, limit);
}

/** Tổng số sự kiện theo từng mức độ nghiêm trọng. */
export function totalsByLevel(series: LevelSeries[] | undefined | null): { level: number; total: number }[] {
    if (!Array.isArray(series)) return [];
    return series
        .map((s) => ({ level: s.level, total: (s.data ?? []).reduce((a, p) => a + Number(p.count ?? 0), 0) }))
        .sort((a, b) => a.level - b.level);
}

/** Tổng riêng các mức nặng (High = 3, Critical = 4) — dùng cho ô cảnh báo. */
export function severeTotal(series: LevelSeries[] | undefined | null): number {
    return totalsByLevel(series)
        .filter((x) => x.level >= 3)
        .reduce((a, x) => a + x.total, 0);
}

/** Mốc thời gian đông nhất, để hiển thị trong ô chỉ số. */
export function peakBucket(series: { data: Point[] }[] | undefined | null, buckets: string[]): { bucket: string; total: number } | null {
    const totals = totalsByBucket(series, buckets);
    let best = -1;
    let idx = -1;
    totals.forEach((v, i) => {
        if (v > best) {
            best = v;
            idx = i;
        }
    });
    if (idx < 0 || best <= 0) return null;
    return { bucket: buckets[idx], total: best };
}

/* ===================== Biểu đồ: xu hướng (đường, có tô nền) ===================== */
export function buildTrendData(labels: string[], personTotals: number[], severityTotals: number[] | null, personLabel: string, severityLabel: string): ChartData<'line'> {
    const datasets: any[] = [
        {
            label: personLabel,
            data: personTotals,
            borderColor: PERSON_PALETTE[0],
            backgroundColor: hexToRgba(PERSON_PALETTE[0], 0.16),
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.35,
            fill: true
        }
    ];

    // Chỉ chồng đường sự kiện khi hai biểu đồ cùng độ chi tiết thời gian,
    // nếu không trục X sẽ lệch nhau.
    if (severityTotals) {
        datasets.push({
            label: severityLabel,
            data: severityTotals,
            borderColor: SEVERITY_META[3].color,
            backgroundColor: hexToRgba(SEVERITY_META[3].color, 0.12),
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.35,
            fill: true
        });
    }

    return { labels, datasets };
}

export function buildTrendOptions(tickCallback?: (full: string) => string): ChartOptions<'line'> {
    return {
        maintainAspectRatio: false,
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 8, right: 8, bottom: 0, left: 0 } },
        plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 14 } },
            tooltip: { mode: 'index', intersect: false }
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: {
                    autoSkip: true,
                    maxRotation: 0,
                    minRotation: 0,
                    callback: function (this: any, value: any, index: number) {
                        const labels: string[] = this?.chart?.data?.labels ?? [];
                        const full = String(labels[index] ?? value ?? '');
                        return tickCallback ? tickCallback(full) : full;
                    }
                }
            },
            y: { beginAtZero: true, grid: { color: 'rgba(156,163,175,0.18)' }, ticks: { precision: 0 } }
        }
    };
}

/* ===================== Biểu đồ: vành khuyên ===================== */
export function buildDoughnutData(labels: string[], values: number[], colors: string[]): ChartData<'doughnut'> {
    return {
        labels,
        datasets: [
            {
                data: values,
                backgroundColor: colors,
                borderColor: '#ffffff',
                borderWidth: 2,
                hoverOffset: 6
            }
        ]
    };
}

export function buildDoughnutOptions(): ChartOptions<'doughnut'> {
    return {
        maintainAspectRatio: false,
        responsive: true,
        cutout: '62%',
        layout: { padding: 8 },
        plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 12 } },
            tooltip: {
                callbacks: {
                    label: (ctx: any) => {
                        const data = ctx.dataset.data as number[];
                        const total = data.reduce((a, b) => a + Number(b), 0);
                        const val = Number(ctx.raw ?? 0);
                        const pct = total ? ((val / total) * 100).toFixed(1) : '0.0';
                        return `${ctx.label}: ${val} (${pct}%)`;
                    }
                }
            }
        }
    };
}

/** Ghi tổng số vào giữa vành khuyên. */
export const doughnutCenterText = {
    id: 'doughnutCenterText',
    afterDraw(chart: any) {
        const ds = chart.data?.datasets?.[0];
        if (!ds) return;
        const total = (ds.data as number[]).reduce((a: number, b: number) => a + Number(b || 0), 0);
        const meta = chart.getDatasetMeta(0);
        const el = meta?.data?.[0] as any;
        if (!el) return;
        const { x, y } = el;
        const { ctx } = chart;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = mauChuPhuTheme();
        ctx.font = '500 11px ui-sans-serif, system-ui, -apple-system';
        ctx.fillText(String(chart.options?.plugins?.title?.text ?? ''), x, y - 12);
        ctx.fillStyle = mauChuTheme();
        ctx.font = '700 22px ui-sans-serif, system-ui, -apple-system';
        ctx.fillText(total.toLocaleString(), x, y + 8);
        ctx.restore();
    }
};

/* Màu chữ vẽ lên canvas phải ĐỌC TỪ CHỦ ĐỀ, không ghi cứng.
   Chart.js vẽ vào canvas nên không thừa hưởng màu chữ của CSS. Trước đây chỗ này
   ghi cứng #111827 — đúng cho nền sáng, nhưng khi mặc định chuyển sang nền tối
   (17/8 - 17/9/2026) thì con số ở giữa biểu đồ tròn gần như chìm vào nền thẻ, mà
   không ai báo lỗi vì chữ vẫn "hiện". Đọc biến --text-color thì đổi chủ đề bằng
   nút chọn giao diện là màu chữ theo ngay. */
function mauChuTheme(duPhong = '#111827'): string {
    if (typeof window === 'undefined') return duPhong;
    const v = getComputedStyle(document.documentElement).getPropertyValue('--text-color').trim();
    return v || duPhong;
}
function mauChuPhuTheme(duPhong = '#6B7280'): string {
    if (typeof window === 'undefined') return duPhong;
    const v = getComputedStyle(document.documentElement).getPropertyValue('--text-color-secondary').trim();
    return v || duPhong;
}

/* ===================== Biểu đồ: cột ngang xếp hạng ===================== */
export function buildRankBarData(rows: { name: string; total: number }[], label: string): ChartData<'bar'> {
    return {
        labels: rows.map((r) => r.name),
        datasets: [
            {
                label,
                data: rows.map((r) => r.total),
                backgroundColor: rows.map((_, i) => hexToRgba(PERSON_PALETTE[i % PERSON_PALETTE.length], 0.85)),
                borderColor: rows.map((_, i) => PERSON_PALETTE[i % PERSON_PALETTE.length]),
                borderWidth: 1,
                borderRadius: 6,
                barPercentage: 0.7,
                categoryPercentage: 0.8
            }
        ]
    };
}

export function buildRankBarOptions(): ChartOptions<'bar'> {
    return {
        indexAxis: 'y',
        maintainAspectRatio: false,
        responsive: true,
        layout: { padding: { top: 4, right: 16, bottom: 0, left: 0 } },
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (ctx: any) => ` ${Number(ctx.raw ?? 0).toLocaleString()}`
                }
            }
        },
        scales: {
            x: { beginAtZero: true, grid: { color: 'rgba(156,163,175,0.18)' }, ticks: { precision: 0 } },
            y: { grid: { display: false } }
        }
    };
}
