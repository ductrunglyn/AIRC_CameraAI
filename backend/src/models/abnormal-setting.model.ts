import { Schema, model } from "mongoose";
import { IAbnormalSetting } from "../interfaces/abnormal-setting.interface";

const AbnormalSettingSchema = new Schema<IAbnormalSetting>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        location_id: { type: Schema.Types.ObjectId, ref: "Location", required: true },
        behavior_id: { type: Schema.Types.ObjectId, ref: "Behavior", required: true },
        severity_id: { type: Schema.Types.ObjectId, ref: "Severity", required: true },
        description: { type: String, default: "" },
        is_active: { type: Boolean, required: true },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    {
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const AbnormalSettingModel = model<IAbnormalSetting>("AbnormalSetting", AbnormalSettingSchema);
