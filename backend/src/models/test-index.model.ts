import { model, Schema } from "mongoose";
import { INormalValues, ITestIndex } from "../interfaces/test-index.interface";

const normalValuesSchema = new Schema<INormalValues>(
    {
        man: { type: String },
        woman: {
            type: String,
        },
        baby: {
            type: String,
        },
    },
    { _id: false }
);

const testIndexSchema = new Schema<ITestIndex>(
    {
        test_index_code: {
            type: String,
            required: [true, "Index code is required"],
        },
        index_name: {
            type: String,
            required: [true, "Index name is required"],
        },
        alias: { type: String },
        unit: { type: String },
        limit: { type: Number, required: [true, "Limit is required"] },
        value_type: {
            type: String,
            enum: ["String", "Number", "Boolean"],
            required: [true, "Value type is required"],
        },
        normal_values: { type: normalValuesSchema },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    { timestamps: true }
);

export const TestIndexModel = model<ITestIndex>("TestIndex", testIndexSchema);
