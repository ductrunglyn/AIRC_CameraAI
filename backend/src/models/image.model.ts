import { Schema, model, Types } from "mongoose";
import { IImage } from "../interfaces/image.interface";

const imageSchema = new Schema<IImage>(
    {
        person_id: { type: String, required: true },
        file_ids: [{ type: String, required: true }], // Could be file paths or storage references
        image_version: { type: Number, required: true },
        uploaded_at: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

export const ImageModel = model<IImage>("Image", imageSchema);