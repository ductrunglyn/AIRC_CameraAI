import { Types } from "mongoose";

export interface IResult {
    lis_lab_indicator_id: string;
    lab_indicator_value: string;
}

export interface ITestResult {
    test_result_code: string;
    status: string;
    raw_value: IResult[];
    adjusted_value: IResult[];
    last_value: IResult[];
    ordinal_number: number;
    createdAt?: Date;
    updatedAt?: Date;
    createdBy?: Types.ObjectId;
    updatedBy?: Types.ObjectId;
    test_request_test_list_array: string[];
    device_code: string;
}
