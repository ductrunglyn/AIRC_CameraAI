import { Types } from "mongoose";

export interface ITestIndexOrder {
    test_index_code: Types.ObjectId;
    display_order: number;
}

export interface ITestList {
    test_list_code: string;
    test_list_name: string;
    description: string;
    status: boolean;
    createdAt: Date;
    createdBy: Types.ObjectId;
    updatedAt: Date;
    updatedBy: Types.ObjectId;
    test_list_parent_code?: Types.ObjectId;
    sample_type_id: Types.ObjectId;
    test_index_array: ITestIndexOrder[];
}
