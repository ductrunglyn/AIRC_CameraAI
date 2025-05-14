import { Schema, model } from "mongoose";
import { IVideo } from "../interfaces/video.interface";

const cameraSchema = new Schema({
  camera_id: { type: String },
  location: { type: String },
  updated_at: { type: Date },
}, { _id: false }); // _id: false nếu không cần id riêng cho camera

const personSchema = new Schema({
  person_id: { type: String },
  full_name: { type: String },
  position: { type: String },
  lastest_image_version: { type: Number },
  updated_at: { type: Date },
  behavior: [{ type: String }],
  timestamps: [{ type: String }],
}, { _id: false });

const videoSchema = new Schema<IVideo>(
    {
        _id: { type: Schema.Types.ObjectId, ref: "videos", default: null },
        camera: cameraSchema,
        person_list: [personSchema],
        video_url: {
            type: String,
            required: [true, "Video url is required"],
            unique: false,
        },
        start_time: {
            type: Date,
            required: [true, "Start time is required"],
        },
        end_time: {
            type: Date,
            required: [true, "End time is required"],
        },
    },
    { timestamps: true }
);

videoSchema.set("toJSON", {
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
  });


export const VideoModel = model<IVideo>("Video", videoSchema);