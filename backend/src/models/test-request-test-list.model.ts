import { Schema, model } from "mongoose";
import { ITestRequestTestList } from "../interfaces/test-request-test-list.interface";
import { TestRequestTestListStatus } from "../enums/test-request-test-list.enum";
import sequencePlugin from "../utils/sequence-plugin";

const testRequestTestListSchema = new Schema<ITestRequestTestList>({
    test_request_test_list_code: {
        type: String,
        unique: true,
    },
    status: {
        type: String,
        enum: Object.values(TestRequestTestListStatus),
        default: TestRequestTestListStatus.WAITINGFORSAMPLING,
    },
    test_list_name: {
        type: String,
        required: [true, "Test list name is required"],
    },
    test_request_code: {
        type: Schema.Types.ObjectId,
        ref: "TestRequest",
    },
    sample_code: {
        type: Schema.Types.ObjectId,
        ref: "Sample",
    },
    test_list_code: {
        type: Schema.Types.ObjectId,
        ref: "TestList",
    },
});

testRequestTestListSchema.plugin(sequencePlugin, {
    fields: {
        test_request_test_list_code: {
            prefix: "TRTL",
            startWith: "100000001",
        },
    },
});

export const TestRequestTestListModel = model<ITestRequestTestList>(
    "TestRequestTestList",
    testRequestTestListSchema
);
