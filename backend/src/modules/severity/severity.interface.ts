import { Types } from "mongoose";

export interface ISeverity {
    _id: Types.ObjectId;
    severity_code: string;
    severity_name: string;
    level: number;
    description: string;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}
