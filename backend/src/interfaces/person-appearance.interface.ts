import { Types } from "mongoose";

export interface IPersonInfo {
    person_code?: string;
    full_name?: string;
    // null khi người đó chưa được gán chức vụ (chức vụ không còn bắt buộc).
    position_id?: Types.ObjectId | null;
    latest_image_version?: number;
    person_last_update_at?: Date;
    [key: string]: any;
}

export interface ISeverityInBehavior {
    severity_id?: Types.ObjectId;
    severity_code?: string;
    severity_name?: string;
    level?: number;
    severity_last_update_at?: Date;
    [key: string]: any;
}

export interface IBehaviorInPersonAppearance {
    behavior_id?: Types.ObjectId;
    behavior_code?: string;
    behavior_name?: string;
    behavior_last_update_at?: Date;
    is_abnormal?: boolean;
    severity?: ISeverityInBehavior;
    [key: string]: any;
}

export interface IAppearance {
    start_time: Date;
    end_time: Date;
    behaviors: IBehaviorInPersonAppearance[];
}

export interface IPersonAppearance {
    _id: Types.ObjectId;
    video_id: Types.ObjectId;
    person_id?: Types.ObjectId;
    display_name?: string | null;
    capture_image_url?: string;
    face_image_urls?: string[];
    video_scanned_at?: Date | null;
    video_scan_note?: string;
    video_scan_tries?: number;
    created_at?: Date;
    updated_at?: Date;
    person_info?: IPersonInfo;
    appearances?: IAppearance;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
}
