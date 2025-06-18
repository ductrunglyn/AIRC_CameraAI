import { Schema, model } from "mongoose";
import { IBehavior } from "../interfaces/behavior.interface";

const BehaviorSchema = new Schema<IBehavior>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        behavior_code: { type: String, required: true, unique: true, immutable: true },
        behavior_name: { type: String, required: true },
        description: { type: String, default: "" },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    {
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const BehaviorModel = model<IBehavior>("Behavior", BehaviorSchema);
