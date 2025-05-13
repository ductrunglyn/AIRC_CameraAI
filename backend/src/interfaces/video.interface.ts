import { Types } from "mongoose";

export interface IPersonInVideo {
    person_id?: string;
    full_name?: string;
    position?: string;
    lastest_image_version?: number;
    updated_at?: Date | string;
    behavior?: string[];
    timestamps?: string[];
    [key: string]: any; // Nếu bạn muốn cho phép trường động khác
}

export interface ICameraInVideo {
    camera_id?: string;
    location?: string;
    updated_at?: Date | string;
    [key: string]: any;
}

export interface IVideo {
    _id: Types.ObjectId;
    camera: ICameraInVideo;
    video_url: string;
    start_time: Date;
    end_time: Date;
    person_list: IPersonInVideo[];
}
