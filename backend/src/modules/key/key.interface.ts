import { Types } from "mongoose";

export interface IKey {
    key_value: string;
    status: string;
    exp: number;
    used_at?: Date;
    end_at?: Date;
    created_at: Date;
    updated_at: Date;
    created_by?: string;
    updated_by?: string;
    assigned_workstation?: Types.ObjectId;
}
