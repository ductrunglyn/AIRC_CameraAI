import { Types } from "mongoose";

export interface IBehavior {
    _id: Types.ObjectId;
    behavior_code: string;
    behavior_name: string;
    description: string;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}
