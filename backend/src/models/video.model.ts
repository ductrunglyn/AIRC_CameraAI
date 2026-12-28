import { Schema, Types, model } from "mongoose";
import { ILocationInCamera, ICameraInVideo, IVideo } from "../interfaces/video.interface";

const LocationSchema = new Schema<ILocationInCamera>(
  {
    location_id: { type: Schema.Types.ObjectId, ref: "Location" },
    location_code: { type: String },
    location_name: { type: String },
    location_last_update_at: { type: Date },
  },
  { _id: false }
);

const CameraSchema = new Schema<ICameraInVideo>(
  {
    camera_id: { type: Schema.Types.ObjectId, ref: "Camera" },
    camera_code: { type: String },
    camera_name: { type: String },
    camera_last_update_at: { type: Date },
    location: LocationSchema,
  },
  { _id: false }
);

const VideoSchema = new Schema<IVideo>(
  {
    _id: { type: Schema.Types.ObjectId, auto: true },
    video_code: { type: String, required: true },
    // Kich thuoc file tren Cloudinary — script don theo dung luong doc truong nay
    // thay vi goi api.resource() cho tung video.
    video_bytes: { type: Number, default: 0 },
    video_url: { type: String, required: false, default: "" },
    person_ids: { type: [Types.ObjectId], required: false, default: [] },
    start_time: { type: Date, required: false },
    end_time: { type: Date, required: false },
    camera: CameraSchema,
    created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { 
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false
  }
);

export const VideoModel = model<IVideo>("Video", VideoSchema);