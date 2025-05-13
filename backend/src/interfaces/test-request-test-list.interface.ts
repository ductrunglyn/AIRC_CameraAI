import { Types } from "mongoose";

export interface ITestRequestTestList {
    test_request_test_list_code: string;
    status: string;
    test_list_name: string;
    test_request_code: Types.ObjectId;
    test_list_code: Types.ObjectId;
    sample_code: Types.ObjectId;
}
