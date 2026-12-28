/**
 * Dữ liệu GIẢ LẬP cho trang tổng quan.
 *
 * Chỉ dùng khi bật cờ NEXT_PUBLIC_DEMO_DATA=true trong frontend/.env, và chỉ
 * chen vào khi API trả về chuỗi rỗng. Hễ backend có dữ liệu thật thì dữ liệu
 * thật luôn được ưu tiên — tắt cờ là trang trở lại y như cũ.
 *
 * Không ghi bất cứ thứ gì vào MongoDB.
 *
 * Định dạng bucket bám đúng theo backend (`#mongoFmt` trong
 * backend/src/modules/report/services/person.report.service.ts):
 *   hour  -> "YYYY-MM-DD HH:00"
 *   day   -> "YYYY-MM-DD"
 *   month -> "YYYY-MM"
 */

export type Granularity = 'hour' | 'day' | 'month';

export type Preset = 'last_24h' | 'today_hourly' | 'month_daily' | 'year_monthly' | 'custom_hourly' | 'custom_daily';

export type DemoPoint = { bucket: string; count: number };
export type DemoPersonSeries = { name: string; data: DemoPoint[] };
export type DemoSeveritySeries = { level: number; data: DemoPoint[] };

export const DEMO_DATA_ENABLED = process.env.NEXT_PUBLIC_DEMO_DATA === 'true';

/* Tên người trong biểu đồ demo. Muốn dùng tên của đơn vị mình thì khai trong
   frontend/.env: NEXT_PUBLIC_DEMO_PEOPLE="Ten Mot,Ten Hai" — không ghi tên người
   thật vào mã, vì kho mã này công khai. */
const TEN_DEMO = (process.env.NEXT_PUBLIC_DEMO_PEOPLE || 'Dinh Van Binh,Nguyen Van Trung,Pham Van Son,Ho Van Tam,Duong Van Tu').split(',').map((t) => t.trim()).filter(Boolean);
const TRONG_SO = [1.0, 0.9, 0.75, 0.6, 0.5];
const DEMO_PEOPLE: { name: string; weight: number }[] = [...TEN_DEMO.map((name, i) => ({ name, weight: TRONG_SO[i] ?? 0.45 })), { name: 'Unknown', weight: 0.35 }];

/* Mức độ nghiêm trọng: đa số là nhẹ, Critical hiếm — nhưng vẫn đủ để hai mức
   High/Critical không tròn xuống 0, nếu không ô "Cảnh báo Cao/Nghiêm trọng"
   luôn hiện 0 và trông như hỏng. */
const DEMO_SEVERITY_WEIGHTS: Record<number, number> = {
    0: 1.0,
    1: 0.7,
    2: 0.45,
    3: 0.26,
    4: 0.11
};

/* Nhịp hoạt động trong ngày: vắng về đêm, hai đỉnh sáng và chiều. */
const HOUR_PROFILE = [1, 1, 1, 1, 1, 2, 4, 9, 15, 17, 15, 11, 8, 13, 17, 16, 13, 10, 6, 4, 3, 2, 1, 1];

/* PRNG có hạt giống: cùng một bucket luôn ra cùng một số, nên biểu đồ không
   nhảy loạn mỗi lần React render lại. */
function seededRandom(seed: string): number {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
    return ((h >>> 0) % 100000) / 100000;
}

const pad = (n: number) => String(n).padStart(2, '0');

const hourBucket = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:00`;
const dayBucket = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthBucket = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** Suy ra granularity + danh sách bucket cho từng preset, giống cách backend chia khoảng. */
function buildBuckets(preset: Preset, from?: Date | null, to?: Date | null): { granularity: Granularity; buckets: string[]; dates: Date[] } {
    const now = new Date();
    const buckets: string[] = [];
    const dates: Date[] = [];

    // CỬA SỔ TRƯỢT 24 GIỜ — phải bám đúng cách backend chia khoảng, xem
    // `#getRange` trong backend/src/modules/report/services/person.report.service.ts:
    // lùi 24 giờ rồi làm tròn xuống đầu giờ, chốt ở cuối giờ hiện tại, ra 25 mốc.
    //
    // Thiếu nhánh này thì `last_24h` rơi xuống nhánh 'tháng theo ngày' ở cuối hàm:
    // biểu đồ ra 30 cột NGÀY trong khi nhãn ghi "24 giờ gần nhất", và hai ô tròn
    // "giờ hiện tại" không tìm thấy mốc giờ nào nên luôn báo không có dữ liệu.
    // Đây lại đúng là preset mặc định của trang, nên lỗi hiện ra ngay khi mở.
    if (preset === 'last_24h') {
        const cur = new Date(now);
        cur.setMinutes(0, 0, 0);
        cur.setHours(cur.getHours() - 24);
        for (let i = 0; i < 25; i++) {
            buckets.push(hourBucket(cur));
            dates.push(new Date(cur));
            cur.setHours(cur.getHours() + 1);
        }
        return { granularity: 'hour', buckets, dates };
    }

    if (preset === 'today_hourly' || preset === 'custom_hourly') {
        const start = preset === 'custom_hourly' && from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0);
        const end = preset === 'custom_hourly' && to ? new Date(to) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23);
        const cur = new Date(start);
        cur.setMinutes(0, 0, 0);
        // Chặn trên để một khoảng custom quá rộng không sinh ra hàng nghìn cột.
        while (cur <= end && buckets.length < 24 * 14) {
            buckets.push(hourBucket(cur));
            dates.push(new Date(cur));
            cur.setHours(cur.getHours() + 1);
        }
        return { granularity: 'hour', buckets, dates };
    }

    if (preset === 'year_monthly') {
        for (let m = 0; m < 12; m++) {
            const d = new Date(now.getFullYear(), m, 1);
            buckets.push(monthBucket(d));
            dates.push(d);
        }
        return { granularity: 'month', buckets, dates };
    }

    // month_daily và custom_daily
    const start = preset === 'custom_daily' && from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), 1);
    const end = preset === 'custom_daily' && to ? new Date(to) : new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const cur = new Date(start);
    cur.setHours(0, 0, 0, 0);
    while (cur <= end && buckets.length < 400) {
        buckets.push(dayBucket(cur));
        dates.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
    }
    return { granularity: 'day', buckets, dates };
}

/** Tương lai thì chưa thể có dữ liệu — trả 0 cho các mốc chưa tới. */
function isFuture(date: Date, granularity: Granularity): boolean {
    const now = new Date();
    if (granularity === 'hour') return date.getTime() > now.getTime();
    if (granularity === 'day') return date > new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return date > new Date(now.getFullYear(), now.getMonth(), 1);
}

/* Tổng lượt của một ngày làm việc trọn vẹn = tổng nhịp 24 giờ. Ba mức thời gian
   đều quy về con số này, nếu không xem theo năm lại ra ít hơn xem theo tháng. */
const DAY_SUM = HOUR_PROFILE.reduce((a, b) => a + b, 0);
const WEEKEND_FACTOR = 0.28;
/* Trộn ngày thường / cuối tuần: 5 ngày thường + 2 ngày cuối tuần mỗi tuần. */
const AVG_DAY_FACTOR = (5 + 2 * WEEKEND_FACTOR) / 7;
/* Hè và cuối năm thưa hơn một chút. */
const SEASONAL = [0.92, 0.98, 1.05, 1.0, 0.96, 0.7, 0.62, 0.78, 1.08, 1.06, 1.02, 0.82];

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;
const daysInMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();

/**
 * Độ "đông" của một mốc thời gian, trước khi nhân trọng số từng chuỗi.
 * Hệ số mùa áp cho cả ba mức, nhờ vậy tổng của một tháng xấp xỉ tổng các ngày
 * trong tháng đó, và tổng một ngày xấp xỉ tổng 24 giờ của ngày đó.
 */
function baseIntensity(date: Date, granularity: Granularity): number {
    const seasonal = SEASONAL[date.getMonth()];

    if (granularity === 'hour') return HOUR_PROFILE[date.getHours()] * seasonal;

    if (granularity === 'day') {
        const full = DAY_SUM * (isWeekend(date) ? WEEKEND_FACTOR : 1) * seasonal;
        // Ngày hôm nay mới chạy được một phần -> chỉ tính phần giờ đã trôi qua,
        // nếu không cột hôm nay lại cao bằng một ngày trọn vẹn.
        const now = new Date();
        const isToday = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
        if (!isToday) return full;
        const elapsed = HOUR_PROFILE.slice(0, now.getHours() + 1).reduce((a, b) => a + b, 0);
        return full * (elapsed / DAY_SUM);
    }

    // Tháng = số ngày × trung bình một ngày. Tháng đang diễn ra chỉ tính tới hôm nay,
    // nếu không tháng hiện tại sẽ cao vọt so với số liệu thực tế đã ghi nhận.
    const now = new Date();
    const isCurrentMonth = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    const elapsed = isCurrentMonth ? now.getDate() : daysInMonth(date);
    return elapsed * DAY_SUM * AVG_DAY_FACTOR * seasonal;
}

export function buildDemoPersonReport(
    preset: Preset,
    from?: Date | null,
    to?: Date | null
): { granularity: Granularity; series: DemoPersonSeries[] } {
    const { granularity, buckets, dates } = buildBuckets(preset, from, to);

    const series = DEMO_PEOPLE.map(({ name, weight }) => ({
        name,
        data: buckets.map((bucket, i) => {
            if (isFuture(dates[i], granularity)) return { bucket, count: 0 };
            const jitter = 0.55 + seededRandom(`p|${name}|${bucket}`) * 0.9;
            const count = Math.round(baseIntensity(dates[i], granularity) * weight * jitter * 0.35);
            return { bucket, count: Math.max(0, count) };
        })
    }));

    return { granularity, series };
}

export function buildDemoSeverityReport(
    preset: Preset,
    from?: Date | null,
    to?: Date | null
): { granularity: Granularity; series: DemoSeveritySeries[] } {
    const { granularity, buckets, dates } = buildBuckets(preset, from, to);

    const series = Object.entries(DEMO_SEVERITY_WEIGHTS).map(([lvl, weight]) => {
        const level = Number(lvl);
        return {
            level,
            data: buckets.map((bucket, i) => {
                if (isFuture(dates[i], granularity)) return { bucket, count: 0 };
                const jitter = 0.5 + seededRandom(`s|${level}|${bucket}`) * 1.0;
                const count = Math.round(baseIntensity(dates[i], granularity) * weight * jitter * 0.3);
                return { bucket, count: Math.max(0, count) };
            })
        };
    });

    return { granularity, series };
}

/** Chuỗi rỗng, hoặc có chuỗi nhưng mọi giá trị đều bằng 0. */
export function isSeriesEmpty(series: { data: { count: number }[] }[] | undefined | null): boolean {
    if (!Array.isArray(series) || series.length === 0) return true;
    return !series.some((s) => Array.isArray(s.data) && s.data.some((p) => Number(p.count) > 0));
}
