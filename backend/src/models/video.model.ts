import { Schema, model } from "mongoose";
import { ILocationInVideo, ICameraInVideo, IVideo } from "../interfaces/video.interface";

const LocationSchema = new Schema<ILocationInVideo>(
  {
    location_id: { type: Schema.Types.ObjectId, ref: "Location" },
    location_code: { type: String },
    location_name: { type: String },
    location_lastest_update_at: { type: Date },
  },
  { _id: false }
);

const CameraSchema = new Schema<ICameraInVideo>(
  {
    camera_id: { type: Schema.Types.ObjectId, ref: "Camera" },
    camera_code: { type: String },
    camera_name: { type: String },
    camera_lastest_update_at: { type: Date },
    location: LocationSchema,
  },
  { _id: false }
);

const VideoSchema = new Schema<IVideo>(
  {
    _id: { type: Schema.Types.ObjectId, auto: true },
    video_code: { type: String, required: true },
    video_url: { type: String, required: false },
    people_ids: { type: [String], required: false },
    camera: CameraSchema,
    created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { 
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false
  }
);

VideoSchema.set("toJSON", 
  {
    transform: (_, ret) => {
      return {
        _id: ret._id,
        camera: ret.camera,
        start_time: ret.start_time,
        end_time: ret.end_time,
        video_url: ret.video_url,
        person_list: ret.person_list,
      };
    },
  }
);

export const VideoModel = model<IVideo>("Video", VideoSchema);