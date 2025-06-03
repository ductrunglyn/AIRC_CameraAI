import { Schema, model } from "mongoose";
import { IPosition } from "../interfaces/position.interface";

const PositionSchema = new Schema<IPosition>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        position_code: { type: String, required: true, unique: true, immutable: true },
        position_name: { type: String, required: true },
        description: { type: String, default: "" },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    {
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const PositionModel = model<IPosition>("Position", PositionSchema);
