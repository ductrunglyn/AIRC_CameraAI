import { Types } from "mongoose";

export interface IPerson {
    _id: Types.ObjectId;
    person_id: string;
    full_name: string;
    birth_date: Date;
    email: string;
    phone_number: string;  
    address: string;
    position: string;
    lastest_img_version: number;
    created_at: Date;
    updated_at: Date;
}