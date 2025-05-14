import { Schema, model } from "mongoose";
import { ISampleType } from "../interfaces/sample-type.interface";

const sampleTypeSchema = new Schema<ISampleType>(
    {
        sample_type_code: {
            type: String,
            required: [true, "Sample type code is required"],
            unique: true,
        },
        type_name: {
            type: String,
            required: [true, "Type name is required"],
            unique: true,
        },
        storage_conditions: {
            type: String,
            required: [true, "Storage conditions are required"],
        },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    { timestamps: true }
);

export const SampleTypeModel = model<ISampleType>("SampleType", sampleTypeSchema);