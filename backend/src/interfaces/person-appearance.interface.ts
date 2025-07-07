import { Types } from "mongoose";

export interface IPersonInfo {
    person_code?: string;
    full_name?: string;
    position_id?: Types.ObjectId;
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
    capture_image_ids?: Types.ObjectId[];
    created_at?: Date;
    updated_at?: Date;
    person_info?: IPersonInfo;
    appearances?: IAppearance[];
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
}
