import { Types } from "mongoose";

export interface IDeviceTestIndex {
    device_test_index: string;
    device_unit: string;
    convert_to: number;
    status: boolean;
    createdAt: Date;
    updatedAt: Date;
    createdBy?: Types.ObjectId;
    updatedBy?: Types.ObjectId;
    test_index_code: string;
    device_code: string;
}