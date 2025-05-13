import { Types } from "mongoose";

export interface ICameraTestIndex {
    camera_test_index: string;
    camera_unit: string;
    convert_to: number;
    status: boolean;
    createdAt: Date;
    updatedAt: Date;
    createdBy?: Types.ObjectId;
    updatedBy?: Types.ObjectId;
    test_index_code: string;
    camera_code: string;
}