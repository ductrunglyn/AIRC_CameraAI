import { Schema, model } from "mongoose";
import { ICameraTestIndex } from "../interfaces/camera-test-index.interface";

const cameraTestIndexSchema = new Schema<ICameraTestIndex>(
    {
        camera_test_index: {
            type: String,
            required: [true, "Camera test index is required"],
        },
        camera_unit: {
            type: String,
            required: [true, "Camera unit is required"],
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
        camera_code: {
            type: String,
            required: [true, "Camera code is required"],
        },
    },
    { timestamps: true }
);

export const CameraTestIndexModel = model<ICameraTestIndex>(
    "CameraTestIndex",
    cameraTestIndexSchema
);
