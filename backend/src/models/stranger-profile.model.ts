import { Schema, model } from "mongoose";

/**
 * Hồ sơ DUYỆT của một người lạ ("Stranger 14") — trang Huấn luyện khuôn mặt, tab
 * Người lạ (2/10/2026).
 *
 * Lượt xuất hiện vẫn nằm ở personappearances (gom theo display_name). Bảng này chỉ
 * giữ những gì lịch sử không có: quản trị viên đã quyết định gì, và bộ ảnh mẫu đã
 * chọn để huấn luyện.
 *
 *   collecting  chưa đủ ảnh tốt (dưới 6) — chỉ lưu lịch sử
 *   pending     đủ ảnh, chờ quản trị viên quyết định
 *   held        "để chờ": đợi thêm dữ liệu; tự quay về pending khi có thêm ảnh tốt
 *   rejected    từ chối — không bao giờ đưa vào huấn luyện
 *   promoted    đã thành người đã biết (Người cũ N hoặc nhân sự)
 */
export enum StrangerStatus {
    COLLECTING = "collecting",
    PENDING = "pending",
    HELD = "held",
    REJECTED = "rejected",
    PROMOTED = "promoted",
}

const SampleSchema = new Schema(
    { url: { type: String, required: true }, q: { type: Number, default: 0 }, sim: { type: Number, default: 0 } },
    { _id: false }
);

const StrangerProfileSchema = new Schema(
    {
        label: { type: String, required: true, unique: true },
        status: { type: String, enum: Object.values(StrangerStatus), default: StrangerStatus.COLLECTING },
        samples: { type: [SampleSchema], default: [] },
        good_count: { type: Number, default: 0 },
        // Số ảnh mặt đã chấm — khác số ảnh hiện có nghĩa là có dữ liệu mới cần chấm.
        evaluated_count: { type: Number, default: 0 },
        rejected_reasons: { type: Schema.Types.Mixed, default: {} },
        // "Để chờ" lúc đang có bao nhiêu ảnh tốt — có thêm thì tự trả về chờ duyệt.
        held_good_count: { type: Number, default: 0 },
        promoted_person_id: { type: Schema.Types.ObjectId, ref: "Person", default: null },
        // "returning" = Người cũ N; "person" = nhân sự nhập đủ thông tin;
        // "merged" = nhận diện lại thấy trùng một người đã biết.
        promoted_kind: { type: String, default: "" },
        promoted_name: { type: String, default: "" },
        promoted_at: { type: Date, default: null },
    },
    { timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, versionKey: false }
);

export const StrangerProfileModel = model("StrangerProfile", StrangerProfileSchema);
