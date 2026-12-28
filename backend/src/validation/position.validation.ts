import { object, string } from "zod";

export const CreatePositionSchema = object({
    // Tuỳ chọn: bỏ trống thì máy chủ tự sinh mã tuần tự (POS001, POS002…).
    // Vẫn nhận mã do người dùng đặt, để không phá vỡ dữ liệu và quy ước sẵn có.
    position_code: string().optional(),
    position_name: string({ required_error: "Position name is required" }),
    description: string().optional(),
});

export const UpdatePositionSchema = CreatePositionSchema.partial();
