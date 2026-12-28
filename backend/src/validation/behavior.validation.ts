import { object, string } from "zod";

export const CreateBehaviorSchema = object({
    // Tuỳ chọn: bỏ trống thì máy chủ tự sinh mã tuần tự (BEH001, BEH002…).
    // Vẫn nhận mã do người dùng đặt, để không phá vỡ dữ liệu và quy ước sẵn có.
    behavior_code: string().optional(),
    behavior_name: string({ required_error: "Behavior name is required" }),
    description: string().optional(),
});

export const UpdateBehaviorSchema = CreateBehaviorSchema.partial();
