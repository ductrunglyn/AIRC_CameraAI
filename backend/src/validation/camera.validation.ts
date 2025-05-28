import { Types } from "mongoose";
import { object, string, TypeOf, date, boolean, number } from "zod";

export const CreateCameraSchema = object({
    camera_code: string({ required_error: "Camera code is required" }),
    camera_name: string({ required_error: "Camera name is required" }),
    ip_address: string({ required_error: "IP address is required" }),
    port: number({ required_error: "Port is required" }),
    connection_string: string({ required_error: "Connection URL is required" }),
    location: string({ required_error: "Location is required" }),
    resolution: string({ required_error: "Resolution is required" }),
    fps: number({ required_error: "FPS is required" }),
    location_id: string({ required_error: "Location ID is required" }),
    status: string().optional(),

});

export const CameraTestSchema = object({
    port: CreateCameraSchema.shape.port,
    ip_address: CreateCameraSchema.shape.ip_address,
    connection_string: CreateCameraSchema.shape.connection_string,
});

export const UpdateCameraSchema = CreateCameraSchema.partial();
