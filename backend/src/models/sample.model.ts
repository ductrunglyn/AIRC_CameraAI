import { Schema, model } from "mongoose";
import { ISample } from "../interfaces/sample.interface";

const sampleSchema = new Schema<ISample>(
    {
        sample_code: {
            type: String,
            required: [true, "Sample code is required"],
            unique: true,
        },
        sample_date: {
            type: Date,
            required: [true, "Sample date is required"],
        },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        rack: { type: Schema.Types.ObjectId, ref: "Rack" },
        sample_type_id: {
            type: String,
            required: [true, "Sample type code is required"],
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

sampleSchema.virtual("sample_type", {
    ref: "SampleType",
    localField: "sample_type_id",
    foreignField: "sample_type_id",
    justOne: true,
});

export const SampleModel = model<ISample>("Sample", sampleSchema);
