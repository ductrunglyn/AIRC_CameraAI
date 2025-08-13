import { Schema, Types } from "mongoose";

export interface IImage {
    _id: Types.ObjectId;
    person_id: string;
    version: number;
    public_id: string;
    image_url: string;
    created_by?: Types.ObjectId;
    updated_by?: Types.ObjectId;
    created_at?: Date;
    updated_at?: Date;
}
