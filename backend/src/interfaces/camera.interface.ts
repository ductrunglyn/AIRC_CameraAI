import { Types } from "mongoose";

export interface ICamera {
    _id: Types.ObjectId;
    camera_code: string;
    camera_name: string;
    ip_address: string;
    port: number;
    connection_string: string;
    resolution: string;
    fps: number;
    location_id: Types.ObjectId;
    status: string;
    /** Camera chính của hệ thống. Đúng MỘT camera được bật cờ này. */
    is_main: boolean;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}