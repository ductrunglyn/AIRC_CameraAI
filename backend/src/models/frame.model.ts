import { Schema, model, Types } from "mongoose";
import { IFrame } from "../interfaces/frame.interface";

const FrameSchema = new Schema<IFrame>(
    {
        _id: { type: Schema.Types.ObjectId, ref: "frames", default: null },
        video_id : { type: Schema.Types.ObjectId, ref: "Video", required: true },
        frame_number: { type: Number, required: true },
        timestamp: { type: Date, required: true },
        person: [{ type: Types.ObjectId, ref: "Person" }], // Storing Person IDs
    },
    { timestamps: true }
);

export const FrameModel = model<IFrame>("Frame", FrameSchema);
