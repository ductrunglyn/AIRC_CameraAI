import { Types } from "mongoose";

export interface ILocationInCamera {
    location_id?: Types.ObjectId;
    location_code?: string;
    location_name?: string;
    location_last_update_at?: Date;
    [key: string]: any;
}

export interface ICameraInVideo {
    camera_id?: Types.ObjectId;
    camera_code?: string;
    camera_name?: string;
    camera_last_update_at?: Date;
    location?: ILocationInCamera;
    [key: string]: any;
}

export interface IVideo {
    _id: Types.ObjectId;
    video_code: string;
    video_bytes?: number;
    video_url: string;
    person_ids: Types.ObjectId[];
    start_time: Date;
    end_time: Date;
    created_at?: Date;
    updated_at?: Date;
    camera: ICameraInVideo;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
}
