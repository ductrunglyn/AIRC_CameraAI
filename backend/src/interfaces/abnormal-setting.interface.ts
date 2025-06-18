import { Types } from "mongoose";

export interface IAbnormalSetting {
    _id: Types.ObjectId;
    location_id: Types.ObjectId;
    behavior_id: Types.ObjectId;
    severity_id: Types.ObjectId;
    description: string;
    is_active: boolean;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}
