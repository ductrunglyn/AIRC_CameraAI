import { Schema, Types } from "mongoose";

export interface IDetection {
    _id: Types.ObjectId;
    camera : Object;
    id_video : Types.ObjectId;
    detection_time: Date;
    bounding_box: Array<number>;
    confidence: number;
    persons: Array<Object>;
    // created_At : Date;
    // updated_At : Date;
    // createdBy?: Types.ObjectId;
    // updatedBy?: Types.ObjectId;
}

