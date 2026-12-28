/**
 * Tên và mô tả hành vi bằng tiếng Việt — CHỈ ở phần hiển thị.
 *
 * Vì sao không sửa thẳng trong CSDL: máy AI tra hành vi theo TÊN tiếng Anh
 * (`GET /behaviors?behavior_name=<nhãn>`, modules/storage/person_data.py), nên
 * đổi "Walking" thành "Đi bộ" trong CSDL là máy AI không còn ghép được hành vi
 * nào. Tên gốc vẫn là khoá; giao diện dịch khi hiện ra.
 *
 * Mô tả chỉ được dịch khi còn ĐÚNG câu mẫu tiếng Anh lúc cài đặt — ai đã tự sửa
 * mô tả thì hiện đúng chữ người đó viết.
 */
const BANG: Record<string, { ten: string; moTaGoc?: string; moTa?: string }> = {
    loitering: {
        ten: 'Lảng vảng',
        moTaGoc: 'A person lingering or remaining in an area for an unusually long period without a clear purpose.',
        moTa: 'Một người nán lại hoặc quanh quẩn ở một khu vực lâu bất thường mà không có mục đích rõ ràng.'
    },
    fighting: {
        ten: 'Đánh nhau',
        moTaGoc: 'Physical altercation or aggressive interaction between two or more individuals.',
        moTa: 'Xô xát hoặc hành động hung hăng giữa hai người trở lên.'
    },
    fight: { ten: 'Đánh nhau' },
    running: {
        ten: 'Chạy',
        moTaGoc: 'A person running in a restricted or sensitive area, which may indicate an emergency or suspicious activity.',
        moTa: 'Một người chạy trong khu vực hạn chế hoặc nhạy cảm — có thể là tình huống khẩn cấp hoặc hành vi đáng ngờ.'
    },
    'falling down': {
        ten: 'Ngã',
        moTaGoc: 'A person collapsing or falling, possibly indicating a health emergency or accident.',
        moTa: 'Một người ngã hoặc gục xuống — có thể do sự cố sức khoẻ hoặc tai nạn.'
    },
    walking: {
        ten: 'Đi bộ',
        moTaGoc: 'Normal walking behavior, typically used as a baseline for comparison with other activities.',
        moTa: 'Đi lại bình thường, dùng làm mốc để so với các hành vi khác.'
    },
    standing: {
        ten: 'Đứng',
        moTaGoc: 'A person standing still, which may indicate waiting, observation, or potential loitering behavior.',
        moTa: 'Một người đứng yên — có thể đang chờ, đang quan sát, hoặc có dấu hiệu lảng vảng.'
    },
    sitting: {
        ten: 'Ngồi',
        moTaGoc: 'A person sitting down, which may indicate rest, work, or potential unauthorized presence in restricted areas.',
        moTa: 'Một người ngồi xuống — có thể đang nghỉ, đang làm việc, hoặc có mặt trái phép trong khu vực hạn chế.'
    },
    'waving 2 hands': {
        ten: 'Vẫy hai tay',
        moTaGoc: 'A person waving with both hands, often indicating distress, emergency, or trying to get attention.',
        moTa: 'Một người vẫy cả hai tay — thường là cần giúp đỡ, gặp nguy hiểm hoặc muốn gây chú ý.'
    },
    'waving 1 hand': {
        ten: 'Vẫy một tay',
        moTaGoc: 'A person waving with one hand, typically used for greeting, signaling, or trying to communicate.',
        moTa: 'Một người vẫy một tay — thường để chào, ra hiệu hoặc muốn trao đổi.'
    },
    'clapping hands': {
        ten: 'Vỗ tay',
        moTaGoc: 'A person clapping hands, which may indicate celebration, applause, or trying to get attention.',
        moTa: 'Một người vỗ tay — có thể đang hoan nghênh, cổ vũ hoặc muốn gây chú ý.'
    },
    // Nhãn thô máy AI phát ra (modules/multi_task/config.py LABELS_ACTION).
    jumping: {
        ten: 'Nhảy',
        moTaGoc: 'A person jumping in place, which may indicate excitement, play, or trying to get attention.',
        moTa: 'Một người nhảy tại chỗ — có thể đang phấn khích, đùa nghịch hoặc muốn gây chú ý.'
    },
    'jumping jacks': {
        ten: 'Bật nhảy dang tay',
        moTaGoc: 'A person doing jumping jacks (jumping while spreading arms and legs), usually exercise or warming up.',
        moTa: 'Một người bật nhảy dang tay chân — thường là tập thể dục hoặc khởi động.'
    },
    boxing: {
        ten: 'Đấm',
        moTaGoc: 'A person making punching motions, which may indicate shadow boxing, exercise, or aggressive behavior.',
        moTa: 'Một người vung tay đấm — có thể đang tập đấm, tập thể dục, hoặc có hành vi hung hăng.'
    },
    'waving 2hands': { ten: 'Vẫy hai tay' },
    'waving 1hand': { ten: 'Vẫy một tay' },
    noaction: { ten: 'Không có hành động' }
};

const khoa = (ten?: string | null) =>
    String(ten ?? '')
        .trim()
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ');

const laTiengViet = (lang?: string) => String(lang ?? '').toLowerCase().startsWith('vi');

/** "Walking" -> "Đi bộ" khi giao diện đang là tiếng Việt; tên lạ giữ nguyên. */
export const tenHanhVi = (ten: string | null | undefined, lang?: string): string => {
    if (!ten) return '';
    if (!laTiengViet(lang)) return ten;
    return BANG[khoa(ten)]?.ten ?? ten;
};

/** Mô tả mẫu tiếng Anh -> tiếng Việt; mô tả người dùng tự viết giữ nguyên. */
export const moTaHanhVi = (ten: string | null | undefined, moTa: string | null | undefined, lang?: string): string => {
    const goc = moTa ?? '';
    if (!laTiengViet(lang)) return goc;
    const muc = BANG[khoa(ten)];
    return muc?.moTa && muc.moTaGoc && goc.trim() === muc.moTaGoc ? muc.moTa : goc;
};

/** "BEH005 - Walking" -> "BEH005 - Đi bộ" (chuỗi hiển thị ở ô chọn, bảng cảnh báo). */
export const hienThiHanhVi = (display: string | null | undefined, lang?: string): string => {
    const s = String(display ?? '');
    const i = s.indexOf(' - ');
    if (i < 0) return tenHanhVi(s, lang);
    return `${s.slice(0, i)} - ${tenHanhVi(s.slice(i + 3), lang)}`;
};
