import { object, string, number, boolean } from "zod";

export const CreateCameraSchema = object({
    // Tuỳ chọn: bỏ trống thì máy chủ tự sinh mã tuần tự (CAM001, CAM002…).
    // Vẫn nhận mã do người dùng đặt, để không phá vỡ dữ liệu và quy ước sẵn có.
    camera_code: string().optional(),
    camera_name: string({ required_error: "Camera name is required" }),
    ip_address: string({ required_error: "IP address is required" }),
    port: number({ required_error: "Port is required" }),
    connection_string: string({ required_error: "Connection URL is required" }),
    location_id: string({ required_error: "Location ID is required" }),
    resolution: string().optional(),
    fps: number().optional(),
    status: string({ required_error: "Status is required" }),
    is_main: boolean().optional(),

});

export const UpdateCameraSchema = CreateCameraSchema.partial();

export const CameraTestSchema = object({
    port: CreateCameraSchema.shape.port,
    ip_address: CreateCameraSchema.shape.ip_address,
    connection_string: CreateCameraSchema.shape.connection_string,
});