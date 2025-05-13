import { Types } from "mongoose";

export interface ITcpClientParameters {
    ip_address: string;
    port: number;
}

export interface ICamera {
    _id: Types.ObjectId; // MongoDB's default ObjectId
    camera_code: string; // Stores what used to be "camera_id"
    ip_address: string;
    port: number;
    connection_url: string;
    location: string;
    resolution: string;
    fps: number;
    status: string;
    created_at: Date;
    updated_at: Date;
    createdBy: Types.ObjectId;
    updatedBy: Types.ObjectId;
}