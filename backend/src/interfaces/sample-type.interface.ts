import { Types } from "mongoose";

export interface ISampleType {
    sample_type_code: string;
    type_name: string;
    storage_conditions: string;
    createdAt: Date;
    updatedAt: Date;
    createdBy?: Types.ObjectId;
    updatedBy?: Types.ObjectId;
}