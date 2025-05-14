import { Schema, model } from "mongoose";
import { IDeviceTestIndex } from "../interfaces/device-test-index.interface";

const deviceTestIndexSchema = new Schema<IDeviceTestIndex>(
    {
        device_test_index: {
            type: String,
            required: [true, "Device test index is required"],
        },
        device_unit: {
            type: String,
            required: [true, "Device unit is required"],
        },
        convert_to: {
            type: Number,
            required: [true, "Convert to is required"],
        },
        status: {
            type: Boolean,
            default: true,
        },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        test_index_code: {
            type: String,
            required: [true, "Test index code is required"],
        },
        device_code: {
            type: String,
            required: [true, "Device code is required"],
        },
    },
    { timestamps: true }
);

export const DeviceTestIndexModel = model<IDeviceTestIndex>(
    "DeviceTestIndex",
    deviceTestIndexSchema
);
