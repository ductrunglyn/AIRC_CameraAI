import { CameraModel } from "../../../models/camera.model";

const AI_SERVER_URL = process.env.AI_SERVER_URL || "http://127.0.0.1:1102";

/**
 * Thống kê camera theo TÌNH TRẠNG THẬT, không theo cột status trong CSDL.
 *
 * VÌ SAO ĐỔI (26/8/2026)
 * Trang tổng quan báo "5 camera hoạt động" trong khi thực tế chỉ 3 cái quay được.
 * Nguyên nhân: hàm này đếm theo cột `status` — thứ người dùng ĐẶT trong trang quản
 * lý camera, không phải thứ hệ thống ĐO được. CAM002 (RTSP không tới được) và
 * CAM004 (đường dẫn file của máy Windows) vẫn để "Active" nên vẫn được đếm.
 *
 * Một con số trên trang tổng quan mà không khớp với thực tế thì tệ hơn là không có
 * con số nào: người xem tin vào nó và không đi kiểm tra nữa.
 *
 * Giờ hỏi máy chủ AI xem camera nào ĐANG QUAY THẬT (đọc biến trong bộ nhớ, gần như
 * tức thì), rồi chia làm ba nhóm rõ nghĩa. Máy chủ AI không trả lời được thì lùi về
 * cách đếm cũ và nói rõ là số liệu theo cấu hình.
 */
export class CameraReportService {

    /** Mã những camera đang thật sự quay. null nghĩa là không hỏi được. */
    private dangQuay = async (): Promise<Set<string> | null> => {
        try {
            const res = await fetch(`${AI_SERVER_URL}/cameras/running`, {
                signal: AbortSignal.timeout(4000),
            });
            if (!res.ok) return null;
            const data: any = await res.json();
            const ma = (data?.cameras ?? [])
                .filter((c: any) => c?.state === "running")
                .map((c: any) => String(c?.camera_code ?? "").toUpperCase())
                .filter(Boolean);
            return new Set<string>(ma);
        } catch {
            // Máy chủ AI chưa lên thì trang tổng quan vẫn phải mở được.
            return null;
        }
    };

    getCameras = async () => {
        const cameras = await CameraModel.find({}, { camera_code: 1, camera_name: 1, status: 1 }).lean();
        const quay = await this.dangQuay();

        // GIỮ NGUYÊN bốn khoá tiếng Anh mà trang tổng quan đang dùng, chỉ đổi Ý NGHĨA
        // từ "cấu hình" sang "đo được". Đổi tên khoá sẽ làm hỏng trang: nó tra cứu
        // theo đúng bốn chuỗi này và bỏ qua mọi khoá lạ, kết quả là mọi ô về 0.
        //   Active      = đang quay thật
        //   Offline     = bật trong cấu hình nhưng không kết nối được
        //   Maintenance = đã tắt trong cấu hình
        //   Error       = để dành, hiện luôn rỗng
        const nhom: Record<string, string[]> = {
            Active: [],
            Offline: [],
            Maintenance: [],
            Error: [],
        };

        for (const c of cameras as any[]) {
            const ten = `${c.camera_code} - ${c.camera_name}`;
            const batTrongCauHinh = String(c.status ?? "Active") === "Active";

            if (!batTrongCauHinh) {
                nhom.Maintenance.push(ten);
            } else if (quay === null) {
                // Không hỏi được máy chủ AI: đừng đoán bừa là đang chạy.
                nhom.Offline.push(ten);
            } else if (quay.has(String(c.camera_code ?? "").toUpperCase())) {
                nhom.Active.push(ten);
            } else {
                nhom.Offline.push(ten);
            }
        }

        return Object.entries(nhom).map(([status, names]) => ({
            status,
            count: names.length,
            camera_names: names,
            // Cho giao diện biết con số này đo được hay chỉ là cấu hình.
            live: quay !== null,
        }));
    };
}
