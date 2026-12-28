import { Types } from "mongoose";

export interface IPerson {
    _id: Types.ObjectId;
    person_code: string;
    full_name: string;
    birth_date: Date;
    gender: string;
    // Không bắt buộc từ 29/9/2026 — xem person.model.ts.
    position_id?: Types.ObjectId | null;
    phone_number?: string;
    email?: string;
    address?: string;
    latest_image_version: number;
    /** Trạng thái duyệt dữ liệu khuôn mặt để đưa vào model AI. */
    face_status?: string;
    /** Video quay khuôn mặt lúc thêm người, để người duyệt xem lại. */
    face_video_url?: string;
    face_trained_at?: Date;
    /** Lỗi tách khuôn mặt chạy nền lần gần nhất; rỗng là không lỗi. */
    face_error?: string;
    face_prev_status?: string;
    /** Hồ sơ này được tạo bằng tay hay bằng luồng ghi danh không chạm. */
    enroll_source?: string;
    /** Còn thiếu thông tin, cần người bổ sung.
     *
     *  Luồng không chạm chỉ hỏi tên và ngày sinh, những trường còn lại để trống.
     *  Cờ này để trang quản trị lọc ra đúng những hồ sơ đó thay vì bắt người dùng
     *  tự dò xem ai thiếu gì. */
    needs_review?: boolean;
    /** Mã phiên ghi danh đã tạo ra hồ sơ, để lần ngược về nhật ký khi có sai sót. */
    enroll_session_id?: string;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}