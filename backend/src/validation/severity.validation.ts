import { number, object, string } from "zod";

export const CreateSeveritySchema = object({
    // Tuỳ chọn: bỏ trống thì máy chủ tự sinh mã tuần tự (SEV001, SEV002…).
    // Vẫn nhận mã do người dùng đặt, để không phá vỡ dữ liệu và quy ước sẵn có.
    severity_code: string().optional(),
    severity_name: string({ required_error: "Severity name is required" }),
    level: number({ required_error: "Level is required" }),
    description: string().optional(),
});

export const UpdateSeveritySchema = CreateSeveritySchema.partial();
