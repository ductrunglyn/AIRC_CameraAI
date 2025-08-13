import { Schema, model } from "mongoose";
import { IKey } from "../interfaces/key.interface";
import { KeyStatus } from "../enums/key.enum";

const keySchema = new Schema<IKey>(
    {
        key_value: {
            type: String,
            required: [true, "Key value is required"],
            unique: true,
        },
        status: {
            type: String,
            enum: Object.values(KeyStatus),
            default: KeyStatus.UNUSED,
        },
        exp: {
            type: Number,
            default: 60,
        },
        used_at: {
            type: Date,
            default: null,
        },
        end_at: {
            type: Date,
            default: null,
        },
        created_by: {
            type: String,
            default: null,
        },
        updated_by: {
            type: String,
            default: null,
        },
        assigned_workstation: {
            type: Schema.Types.ObjectId,
            ref: "Workstation",
        },
    },
    { timestamps: true }
);

export const KeyModel = model<IKey>("Key", keySchema);
