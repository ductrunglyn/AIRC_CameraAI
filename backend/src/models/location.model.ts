import { Schema, model } from "mongoose";
import { ILocation } from "../interfaces/location.interface";

const LocationSchema = new Schema<ILocation>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        location_code: { type: String, required: true, unique: true, immutable: true },
        location_name: { type: String, required: true },
        description: { type: String, default: "" },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    {
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const LocationModel = model<ILocation>("Location", LocationSchema);
