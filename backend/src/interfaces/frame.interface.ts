import { Schema, Types } from "mongoose";

export interface IFrame {
    
    _id: Types.ObjectId;
    video_id : Types.ObjectId;
    frame_number: number;
    timestamp: Date;
    person : Array<Object>;
    // created_At : Date;
    // updated_At : Date;
    // createdBy?: Types.ObjectId;
    // updatedBy?: Types.ObjectId;
}

