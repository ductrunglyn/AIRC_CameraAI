import { Types } from "mongoose";

export interface IPosition {
    _id: Types.ObjectId;
    position_code: string;
    position_name: string;
    description: string;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}
