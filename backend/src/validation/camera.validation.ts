import { Types } from "mongoose";
import { object, string, TypeOf, date, boolean, number } from "zod";

export const CreateCameraSchema = object({
    camera_code: string({ required_error: "Camera code is required" }),
    camera_name: string({ required_error: "Camera name is required" }),
    ip_address: string({ required_error: "IP address is required" }),
    ip_camera: string().optional(),
    connection_url: string({ required_error: "Connection URL is required" }),
    location: string({ required_error: "Location is required" }),
    resolution: string({ required_error: "Resolution is required" }),
    fps: number({ required_error: "FPS is required" }),
    status: string().optional(),

});

export const CameraTestSchema = object({
    camera_name: CreateCameraSchema.shape.camera_name,
    camera_code: CreateCameraSchema.shape.camera_code,
    ip_address: CreateCameraSchema.shape.ip_address,
    connection_url: CreateCameraSchema.shape.connection_url,
    location: CreateCameraSchema.shape.location,
});

export const UpdateCameraSchema = CreateCameraSchema.partial();
