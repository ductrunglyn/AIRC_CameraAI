import { Schema, model } from "mongoose";
import { IPerson } from "../interfaces/person.interface";
import { Gender } from "../enums/gender.enum";
import { FaceStatus } from "../enums/face.enum";
import { EnrollSource } from "../enums/enroll.enum";
const PersonSchema = new Schema<IPerson>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        person_code: { type: String, required: true, unique: true, immutable: true },
        full_name: { type: String, required: true },
        // "Người cũ N" (tạo từ tab Người lạ) không có ngày sinh — không bịa ra một
        // ngày. Mọi nguồn khác vẫn bắt buộc, khớp với CreatePersonSchema.
        birth_date: {
            type: Date,
            required: function (this: any) {
                return this.enroll_source !== EnrollSource.STRANGER;
            },
        },
        gender: { type: String, enum: Object.values(Gender), required: true },
        // Chỉ ba trường BẮT BUỘC: họ tên, giới tính, ngày sinh.
        //
        // Bốn trường dưới đây trước bắt buộc, nay để trống được (17/9 -> 29/9/2026
        // theo yêu cầu): khi thêm nhiều người một lúc, nhập đủ bảy trường cho mỗi
        // người là quá lâu. Nhập phần cơ bản để kịp ghi danh khuôn mặt, phần còn
        // lại admin bổ sung sau ở trang Nhân sự.
        position_id: { type: Schema.Types.ObjectId, ref: "Position", default: null },
        phone_number: { type: String, default: "" },
        email: { type: String, default: "" },
        address: { type: String, default: "" },
        latest_image_version: { type: Number, default: 0 },
        // Dữ liệu khuôn mặt: chờ duyệt -> đã duyệt -> đã vào model.
        face_status: { type: String, enum: Object.values(FaceStatus), default: FaceStatus.NONE },
        face_video_url: { type: String, default: "" },
        face_trained_at: { type: Date, default: null },
        // Tách mặt chạy nền: lỗi lần gần nhất (rỗng = không lỗi), và trạng thái
        // trước khi vào PROCESSING để trả lại đúng chỗ cũ nếu tách hỏng.
        face_error: { type: String, default: "" },
        face_prev_status: { type: String, default: "" },
        // Nguồn gốc hồ sơ. "manual" là nhập tay, "auto" là luồng ghi danh không chạm.
        enroll_source: { type: String, enum: Object.values(EnrollSource), default: EnrollSource.MANUAL },
        needs_review: { type: Boolean, default: false },
        enroll_session_id: { type: String, default: "" },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },  
    { 
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const PersonModel = model<IPerson>("Person", PersonSchema);
