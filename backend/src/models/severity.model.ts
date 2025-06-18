import { Schema, model } from "mongoose";
import { ISeverity } from "../interfaces/severity.interface";

const SeveritySchema = new Schema<ISeverity>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        severity_code: { type: String, required: true, unique: true, immutable: true },
        severity_name: { type: String, required: true },
        level: { type: Number, required: true },
        description: { type: String, default: "" },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    {
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const SeverityModel = model<ISeverity>("Severity", SeveritySchema);
