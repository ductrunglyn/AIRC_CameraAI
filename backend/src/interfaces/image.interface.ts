import { Schema, Types } from "mongoose";

export interface IImage {
    _id: Types.ObjectId;
    person_id: string;
    file_ids: string[]; // File references
    image_version: number;
    uploaded_at: Date;
}
