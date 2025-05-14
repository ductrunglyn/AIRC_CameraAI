import { Schema, model } from "mongoose";
import { ITestResult, IResult } from "../interfaces/test-result.interface";
import sequencePlugin from "../utils/sequence-plugin";

const resultSchema = new Schema<IResult>(
    {
        lis_lab_indicator_id: {
            type: String,
            required: [true, "LIS lab indicator id is required"],
        },
        lab_indicator_value: {
            type: String,
            required: [true, "Lab indicator value is required"],
        },
    },
    { _id: false }
);

const testResultSchema = new Schema<ITestResult>(
    {
        test_result_code: {
            type: String,
            unique: true,
        },
        status: { type: String, required: [true, "Status is required"] },
        raw_value: [resultSchema],
        adjusted_value: [resultSchema],
        last_value: [resultSchema],
        ordinal_number: {
            type: Number,
            required: [true, "Ordinal number is required"],
        },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        test_request_test_list_array: [
            {
                type: String,
                // required: [true, "Test request test list array is required"],
            },
        ],
        device_code: {
            type: String,
            required: [true, "Device code is required"],
        },
    },
    { timestamps: true }
);

testResultSchema.plugin(sequencePlugin, {
    fields: {
        test_result_code: {
            prefix: "TRS",
            startWith: "100000001",
        },
    },
});

export const TestResultModel = model<ITestResult>(
    "TestResult",
    testResultSchema
);
