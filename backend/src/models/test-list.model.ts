import { model, Schema } from "mongoose";
import { ITestIndexOrder, ITestList } from "../interfaces/test-list.interface";
import sequencePlugin from "../utils/sequence-plugin";

const testIndexOrderSchema = new Schema<ITestIndexOrder>(
    {
        test_index_code: {
            type: Schema.Types.ObjectId,
            ref: "TestIndex",
            required: [true, "Test index code is required"],
        },
        display_order: {
            type: Number,
            required: [true, "Display order is required"],
        },
    },
    { _id: false }
);

const testListSchema = new Schema<ITestList>(
    {
        test_list_code: {
            type: String,
            unique: true,
        },
        test_list_name: {
            type: String,
            required: [true, "Test list name is required"],
        },
        description: {
            type: String,
            required: [true, "Description is required"],
        },
        status: { type: Boolean, default: true },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        test_list_parent_code: { type: String, default: null },
        sample_type_id: {
            type: Schema.Types.ObjectId,
            ref: "SampleType",
            required: [true, "Sample type code is required"],
        },
        test_index_array: [{ type: testIndexOrderSchema }],
    },
    {
        timestamps: true,
    }
);

testListSchema.plugin(sequencePlugin, {
    fields: {
        test_list_code: {
            prefix: "TL",
            startWith: "100000001",
        },
    },
});

export const TestListModel = model<ITestList>("TestList", testListSchema);
