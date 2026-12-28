import { Schema, model } from "mongoose";
import { IPersonInfo, ISeverityInBehavior, IBehaviorInPersonAppearance, IPersonAppearance, IAppearance } from "../interfaces/person-appearance.interface";

const PersonSchema = new Schema<IPersonInfo>(
  {
    person_code: { type: String },
    full_name: { type: String },
    position_id: { type: Schema.Types.ObjectId, ref: "Position" },
    latest_image_version: { type: Number },
    person_last_update_at: { type: Date },
  },
  { _id: false }
);

const SeveritySchema = new Schema<ISeverityInBehavior>(
  {
    severity_id: { type: Schema.Types.ObjectId, ref: "Severity" },
    severity_code: { type: String },
    severity_name: { type: String },
    level: { type: Number },
    severity_last_update_at: { type: Date },
  },
  { _id: false }
);

const BehaviorSchema = new Schema<IBehaviorInPersonAppearance>(
  {
    behavior_id: { type: Schema.Types.ObjectId, ref: "Behavior" },
    behavior_code: { type: String },
    behavior_name: { type: String },
    is_abnormal: { type: Boolean },
    behavior_last_update_at: { type: Date },
    severity: SeveritySchema,
  },
  { _id: false }
);

const AppearanceSchema = new Schema<IAppearance>(
  {
    start_time: { type: Date, required: false },
    end_time: { type: Date, required: false },
    behaviors: { type: [BehaviorSchema], default: [] },
  },
  { _id: false }
);

const PersonAppearanceSchema = new Schema<IPersonAppearance>(
  {
    _id: { type: Schema.Types.ObjectId, auto: true },
    video_id: { type: Schema.Types.ObjectId, ref: "Video" },
    person_id: { type: Schema.Types.ObjectId, ref: "Person" },
    // Tên theo vết lúc ghi nhận: tên thật, hoặc "Người lạ 1/2..." khi không nhận ra.
    // person_id vẫn trỏ về bản ghi giữ chỗ Unknown; trường này chỉ để đọc lịch sử.
    display_name: { type: String, default: null },
    capture_image_url: { type: String, default: null },
    // Ảnh khuôn mặt ĐÃ CẮT của người này trong lượt xuất hiện đó.
    // Danh sách vì một lượt có thể giữ vài tấm ở các thời điểm khác nhau; chỉ lưu
    // những khuôn mặt đã CHỐT được danh tính, không lưu mặt còn đang đoán dở.
    face_image_urls: { type: [String], default: [] },
    // Đã nhận diện lại bằng TOÀN BỘ khuôn mặt trong đoạn video chưa (2/10/2026).
    // Lượt mới làm ngay lúc quay xong (máy AI); lượt cũ do việc rà soát lịch sử đọc
    // lại video từ Cloudinary — xem stranger-review.service.ts. null = chưa.
    video_scanned_at: { type: Date, default: null },
    video_scan_note: { type: String, default: "" },
    // Số lần đọc video lỗi (mạng chập chờn) — thử lại tối đa 3 lần rồi thôi.
    video_scan_tries: { type: Number, default: 0 },
    person_info: PersonSchema,
    appearances: AppearanceSchema,
    created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false
  }
);

export const PersonAppearanceModel = model<IPersonAppearance>("PersonAppearance", PersonAppearanceSchema);
