import { Schema, model, Types } from "mongoose";
import { IImage } from "../interfaces/image.interface";

const ImageSchema = new Schema<IImage>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        person_id: { type: String, ref: "Person", required: true },
        version: { type: Number, required: true }, 
        public_id: { type: String, required: true },
        image_url: { type: String, required: true },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    { 
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const ImageModel = model<IImage>("Image", ImageSchema);