import { Types } from "mongoose";

export interface ILocation {
    _id: Types.ObjectId;
    location_code: string;
    location_name: string;
    description: string;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}
