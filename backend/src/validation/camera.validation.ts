import { object, string, number } from "zod";

export const CreateCameraSchema = object({
    camera_code: string({ required_error: "Camera code is required" }),
    camera_name: string({ required_error: "Camera name is required" }),
    ip_address: string({ required_error: "IP address is required" }),
    port: number({ required_error: "Port is required" }),
    connection_string: string({ required_error: "Connection URL is required" }),
    location_id: string({ required_error: "Location ID is required" }),
    resolution: string().optional(),
    fps: number().optional(),
    status: string({ required_error: "Status is required" }),

});

export const UpdateCameraSchema = CreateCameraSchema.partial();

export const CameraTestSchema = object({
    port: CreateCameraSchema.shape.port,
    ip_address: CreateCameraSchema.shape.ip_address,
    connection_string: CreateCameraSchema.shape.connection_string,
});