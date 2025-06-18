import { Types } from "mongoose";

export interface IPerson {
    _id: Types.ObjectId;
    person_code: string;
    full_name: string;
    birth_date: Date;
    gender: string;
    position_id: Types.ObjectId;
    phone_number: string;  
    email: string;
    address: string;
    latest_image_version: number;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}