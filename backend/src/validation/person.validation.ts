import { object, string, array, date, number, boolean } from "zod";
  
  export const CreatePersonSchema = object({
    // Tuỳ chọn: bỏ trống thì máy chủ tự sinh mã tuần tự (PER001, PER002…).
    // Vẫn nhận mã do người dùng đặt, để không phá vỡ dữ liệu và quy ước sẵn có.
    person_code: string().optional(),
    // Bắt buộc: họ tên, giới tính, ngày sinh. Phải khớp với person.model.ts và
    // với cờ `required` ở frontend/app/(main)/person_managements/page.tsx.
    full_name: string({ required_error: "Full name is required" }).trim().min(1, "Full name is required"),
    birth_date: string({ required_error: "Birth date is required" }).min(1, "Birth date is required"),
    gender: string({ required_error: "Gender is required" }).min(1, "Gender is required"),
    // Không bắt buộc — admin bổ sung sau. Nhận cả chuỗi rỗng và null, vì ô để
    // trống trên form gửi lên "" chứ không bỏ hẳn khoá.
    email: string().optional(),
    position_id: string().nullable().optional(),
    phone_number: string().optional(),
    address: string().optional(),
    latest_image_version: number().optional(),
    // Luồng ghi danh không chạm gửi kèm ba trường này. Đều optional để đường tạo
    // hồ sơ bằng tay ở trang Nhân sự không phải đổi gì.
    enroll_source: string().optional(),
    needs_review: boolean().optional(),
    enroll_session_id: string().optional(),
  });
  
  export const UpdatePersonSchema = CreatePersonSchema.partial();
  