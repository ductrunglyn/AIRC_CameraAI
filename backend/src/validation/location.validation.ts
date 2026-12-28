import { object, string } from "zod";

export const CreateLocationSchema = object({
    // Tuỳ chọn: bỏ trống thì máy chủ tự sinh mã tuần tự (LOC001, LOC002…).
    // Vẫn nhận mã do người dùng đặt, để không phá vỡ dữ liệu và quy ước sẵn có.
    location_code: string().optional(),
    location_name: string({ required_error: "Location name is required" }),
    description: string().optional(),
});

export const UpdateLocationSchema = CreateLocationSchema.partial();
