import { Schema, model } from "mongoose";
import { IPersonInfo, ISeverityInBehavior, IBehaviorInPersonAppearance, IPersonAppearance, IAppearance } from "../interfaces/person-appearance.interface";

const PersonSchema = new Schema<IPersonInfo>(
  {
    person_code: { type: String },
    full_name: { type: String },
    position_id: { type: Schema.Types.ObjectId, ref: "Position" },
    latest_image_version: { type: Number },
    person_last_update_at: { type: Date },
  },
  { _id: false }
);

const SeveritySchema = new Schema<ISeverityInBehavior>(
  {
    severity_id: { type: Schema.Types.ObjectId, ref: "Severity" },
    severity_code: { type: String },
    severity_name: { type: String },
    level: { type: Number },
    severity_last_update_at: { type: Date },
  },
  { _id: false }
);

const BehaviorSchema = new Schema<IBehaviorInPersonAppearance>(
  {
    behavior_id: { type: Schema.Types.ObjectId, ref: "Behavior" },
    behavior_code: { type: String },
    behavior_name: { type: String },
    is_abnormal: { type: Boolean },
    behavior_last_update_at: { type: Date },
    severity: SeveritySchema,
  },
  { _id: false }
);

const AppearanceSchema = new Schema<IAppearance>(
  {
    start_time: { type: Date, required: false },
    end_time: { type: Date, required: false },
    behaviors: { type: [BehaviorSchema], default: [] },
  },
  { _id: false }
);

const PersonAppearanceSchema = new Schema<IPersonAppearance>(
  {
    _id: { type: Schema.Types.ObjectId, auto: true },
    video_id: { type: Schema.Types.ObjectId, ref: "Video" },
    person_id: { type: Schema.Types.ObjectId, ref: "Person" },
    capture_image_ids: { type: [Schema.Types.ObjectId], ref: "Image", default: [] },
    person_info: PersonSchema,
    appearances: { type: [AppearanceSchema], default: [] },
    created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false
  }
);

export const PersonAppearanceModel = model<IPersonAppearance>("PersonAppearance", PersonAppearanceSchema);
