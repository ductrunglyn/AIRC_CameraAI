import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

import BadRequestError from "../errors/bad-request.error";
import BadGatewayError from "../errors/bad-gateway.error";
import ConflictError from "../errors/conflict.error";

/**
 * Trang "Báo cáo qua email": gửi tay mail báo cáo xuất hiện bất kỳ lúc nào, ngoài các
 * lần gửi tự động 12:00 và 16:30 (yêu cầu người dùng 21/10/2026) và mail thống kê tuần
 * Chủ nhật 17:00 (26/10/2026).
 *
 * KHÔNG viết lại phần lập báo cáo ở đây: gọi đúng scripts/daily-report.js mà lịch
 * 16:30 đang dùng, nên mail gửi tay và mail tự động giống hệt nhau, chọn ảnh qua
 * cùng một đường (máy AI /faces/best).
 *
 * Chặn lạm dụng — API ra Internet qua tunnel, mà mỗi lần gọi là một bức mail đi từ
 * tài khoản Gmail của chủ hệ thống: route bắt buộc đăng nhập + quyền report.send
 * (xem report.route.ts); ở đây thêm một lần gửi tại một thời điểm, nghỉ tối thiểu
 * 30 giây giữa hai lần, tối đa 20 người nhận, địa chỉ phải đúng dạng email.
 */

const TZ = "Asia/Ho_Chi_Minh";
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const TOI_DA_NGUOI_NHAN = 20;
const NGHI_MS = 30_000;
const LICH_SU_HIEN = 20;

const ROOT =
    [path.resolve(__dirname, "../../.."), path.resolve(process.cwd(), ".."), process.cwd()].find((p) =>
        fs.existsSync(path.join(p, "scripts", "daily-report.js"))
    ) || path.resolve(__dirname, "../../..");
const SCRIPT = path.join(ROOT, "scripts", "daily-report.js");
const TUNNEL = path.join(ROOT, ".tunnel");

const ngayHomNay = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

// Buổi báo cáo — cùng định nghĩa với scripts/daily-report.js (PHIEN), thêm "tuan":
// báo cáo thống kê tuần (26/10/2026, scripts/weekly-report.js). Với "tuan", ngày gửi
// lên là một ngày bất kỳ trong tuần cần báo cáo.
const PHIEN = ["sang", "chieu", "ngay", "tuan"] as const;
type Phien = (typeof PHIEN)[number];
const gioHopLe = (s: string | undefined, macDinh: string) => {
    const v = String(s || "").trim();
    return /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, "0") : macDinh;
};
function kiemPhien(phien?: string): Phien {
    const p = (phien || "ngay") as Phien;
    if (!PHIEN.includes(p)) throw new BadRequestError("Buổi báo cáo không hợp lệ (sang | chieu | ngay | tuan)");
    return p;
}

/** Đọc .tunnel/monitor.env (nơi giữ cấu hình mail). Mỗi lần gọi đọc lại: sửa tệp là có hiệu lực ngay. */
function docCauHinh(): Record<string, string> {
    const kq: Record<string, string> = {};
    try {
        for (const dong of fs.readFileSync(path.join(TUNNEL, "monitor.env"), "utf8").split("\n")) {
            const m = dong.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
            if (m) kq[m[1]] = m[2].replace(/^["']|["']$/g, "");
        }
    } catch {
        /* chưa có tệp: coi như chưa cấu hình */
    }
    return kq;
}

const tachDiaChi = (s?: string) =>
    String(s || "")
        .split(/[,;\s]+/)
        .map((x) => x.trim())
        .filter(Boolean);

function docJson(tep: string) {
    try {
        return JSON.parse(fs.readFileSync(tep, "utf8"));
    } catch {
        return null;
    }
}

function lichSu() {
    try {
        return fs
            .readFileSync(path.join(TUNNEL, "daily-report-history.jsonl"), "utf8")
            .trim()
            .split("\n")
            .filter(Boolean)
            .slice(-LICH_SU_HIEN)
            .map((d) => {
                try {
                    return JSON.parse(d);
                } catch {
                    return null;
                }
            })
            .filter(Boolean)
            .reverse();
    } catch {
        return [];
    }
}

const THU_DAI = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const congNgay = (ngay: string, n: number) => new Date(Date.parse(`${ngay}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const thuCua = (ngay: string) => new Date(`${ngay}T12:00:00Z`).getUTCDay();
/** Thứ Hai của tuần chứa ngày đó — như dauTuan() trong scripts/weekly-report.js. */
const dauTuan = (ngay: string) => congNgay(ngay, -((thuCua(ngay) + 6) % 7));

function kiemNgay(ngay?: string) {
    const d = ngay || ngayHomNay();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00+07:00`))) {
        throw new BadRequestError("Ngày không hợp lệ (cần dạng YYYY-MM-DD)");
    }
    if (d > ngayHomNay()) throw new BadRequestError("Không lập được báo cáo cho ngày chưa tới");
    return d;
}

function chayScript(thamSo: string[]): Promise<{ code: number; ketQua: any; log: string }> {
    return new Promise((resolve) => {
        execFile(
            process.execPath,
            [SCRIPT, ...thamSo, "--json"],
            { cwd: ROOT, timeout: 5 * 60_000, maxBuffer: 20 * 1024 * 1024, env: process.env },
            (err: any, stdout: string, stderr: string) => {
                const dong = String(stdout || "").split("\n").reverse().find((l) => l.startsWith("KETQUA:"));
                let ketQua: any = null;
                try {
                    ketQua = dong ? JSON.parse(dong.slice("KETQUA:".length)) : null;
                } catch {
                    /* để null */
                }
                const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
                resolve({ code, ketQua, log: `${stdout || ""}${stderr || ""}`.slice(-2000) });
            }
        );
    });
}

export class DailyReportService {
    private static dangChay = false;
    private static lanGuiCuoi = 0;

    getStatus = async () => {
        const cfg = docCauHinh();
        const trangThai = docJson(path.join(TUNNEL, "daily-report.state.json")) || {};
        const homNay = ngayHomNay();
        const trua = gioHopLe(cfg.DAILY_REPORT_NOON, "12:00");
        const chieu = gioHopLe(cfg.DAILY_REPORT_END, "16:30");
        // Báo cáo tuần: ngày WEEKLY_REPORT_DAY (0 = Chủ nhật) lúc WEEKLY_REPORT_TIME.
        const thuTuan = /^[0-6]$/.test(String(cfg.WEEKLY_REPORT_DAY ?? "").trim()) ? Number(cfg.WEEKLY_REPORT_DAY) : 0;
        const gioTuan = gioHopLe(cfg.WEEKLY_REPORT_TIME, "17:00");
        const thu2 = dauTuan(homNay);
        const ngayGuiTuan = congNgay(thu2, (thuTuan + 6) % 7);
        const tuan = trangThai.tuan?.week === thu2 && !trangThai.tuan?.skipped ? trangThai.tuan.at : null;
        // Tệp trạng thái bản cũ chỉ có { lastSent, at } — đó là mail 16:30 (buổi chiều).
        const daGui = (phien: Phien) => {
            const t = trangThai[phien] || (phien === "chieu" && trangThai.lastSent ? { date: trangThai.lastSent, at: trangThai.at } : null);
            return t?.date === homNay ? t.at : null;
        };
        return {
            today: homNay,
            schedule: {
                enabled: (process.env.DAILY_REPORT ?? "on") !== "off",
                noon: trua,
                end: chieu,
                slots: [
                    { session: "sang", time: trua, from: "00:00", to: trua, sentAt: daGui("sang") },
                    { session: "chieu", time: chieu, from: trua, to: chieu, summary: true, sentAt: daGui("chieu") },
                    {
                        session: "tuan",
                        time: gioTuan,
                        day: thuTuan,
                        dayName: THU_DAI[thuTuan],
                        week: { from: thu2, to: congNgay(thu2, 6), sendOn: ngayGuiTuan },
                        // Đã qua giờ gửi của tuần này chưa — trang web hiện "Sẽ gửi" hay "Chưa gửi được".
                        passed: Date.now() >= Date.parse(`${ngayGuiTuan}T${gioTuan.padStart(5, "0")}:00+07:00`),
                        sentAt: tuan,
                    },
                ],
            },
            emailConfigured: Boolean(cfg.SMTP_USER && cfg.SMTP_PASS && (cfg.DAILY_REPORT_TO || cfg.ALERT_EMAIL_TO)),
            recipients: tachDiaChi(cfg.DAILY_REPORT_TO || cfg.ALERT_EMAIL_TO),
            // Mail tuần có thể có danh sách riêng (WEEKLY_REPORT_TO), không có thì như mail ngày.
            recipientsWeekly: tachDiaChi(cfg.WEEKLY_REPORT_TO || cfg.DAILY_REPORT_TO || cfg.ALERT_EMAIL_TO),
            sending: DailyReportService.dangChay,
            history: lichSu(),
        };
    };

    preview = async (ngay?: string, phien?: string) => {
        const d = kiemNgay(ngay);
        const p = kiemPhien(phien);
        const tep = path.join(os.tmpdir(), `bao-cao-${d}-${p}-${process.pid}-${Date.now()}.html`);
        try {
            const r = await chayScript(["--preview", "--session", p, "--date", d, "--out", tep]);
            if (r.code !== 0 || !fs.existsSync(tep)) {
                throw new BadGatewayError(r.ketQua?.error || "Không lập được bản xem trước");
            }
            return { html: fs.readFileSync(tep, "utf8"), ...(r.ketQua || {}) };
        } finally {
            fs.rm(tep, { force: true }, () => {});
        }
    };

    send = async ({ date, session, to, by }: { date?: string; session?: string; to?: unknown; by: string }) => {
        const d = kiemNgay(date);
        const p = kiemPhien(session);

        let nguoiNhan: string[] | null = null;
        if (to !== undefined && to !== null && to !== "") {
            nguoiNhan = Array.isArray(to) ? to.map((x) => String(x).trim()).filter(Boolean) : tachDiaChi(String(to));
            const sai = nguoiNhan.filter((x) => !EMAIL.test(x));
            if (sai.length) throw new BadRequestError(`Địa chỉ email không hợp lệ: ${sai.join(", ")}`);
            if (!nguoiNhan.length) throw new BadRequestError("Cần ít nhất một người nhận");
            if (nguoiNhan.length > TOI_DA_NGUOI_NHAN) throw new BadRequestError(`Tối đa ${TOI_DA_NGUOI_NHAN} người nhận mỗi lần`);
            nguoiNhan = [...new Set(nguoiNhan.map((x) => x.toLowerCase()))];
        }

        if (DailyReportService.dangChay) throw new ConflictError("Đang gửi một báo cáo khác, vui lòng đợi");
        const conLai = NGHI_MS - (Date.now() - DailyReportService.lanGuiCuoi);
        if (conLai > 0) throw new ConflictError(`Vừa gửi xong, thử lại sau ${Math.ceil(conLai / 1000)} giây`);

        DailyReportService.dangChay = true;
        try {
            const thamSo = ["--send", "--session", p, "--date", d, "--by", String(by || "admin").slice(0, 60)];
            if (nguoiNhan) thamSo.push("--to", nguoiNhan.join(", "));
            const r = await chayScript(thamSo);
            DailyReportService.lanGuiCuoi = Date.now();
            if (r.code === 0 && r.ketQua?.ok) return r.ketQua;
            if (r.code === 2) throw new BadRequestError("Chưa cấu hình email (SMTP_USER, SMTP_PASS trong .tunnel/monitor.env)");
            throw new BadGatewayError(`Gửi không thành công: ${r.ketQua?.error || r.log.split("\n").filter(Boolean).slice(-1)[0] || "không rõ lỗi"}`);
        } finally {
            DailyReportService.dangChay = false;
        }
    };
}
