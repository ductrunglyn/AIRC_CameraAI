import { Types } from "mongoose";

export interface ICameraInVideo {
    camera_id?: string;
    camera_code?: string;
    camera_name?: string;
    camera_last_update_at?: Date;
    [key: string]: any;
}

export interface ILocationInVideo {
    location_id?: string;
    location_code?: string;
    location_name?: string;
    location_last_update_at?: Date;
    [key: string]: any;
}

export interface IVideo {
    _id: Types.ObjectId;
    video_code: string;
    video_url: string;
    people_ids: Types.ObjectId[];
    start_time: Date;
    end_time: Date;
    created_at?: Date;
    updated_at?: Date;
    camera: ICameraInVideo;
    location: ILocationInVideo;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
}
