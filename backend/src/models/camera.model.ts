import { Schema, model } from "mongoose";
import {
  ICamera
} from "../interfaces/camera.interface";
import { CameraStatus } from "../enums/camera.enum";


const cameraSchema = new Schema<ICamera>(
  {
    _id: { type: Schema.Types.ObjectId, auto: true }, // Auto-generated ObjectId
    camera_code: { type: String, required: true, unique: true }, // Stores original "camera_id"
    ip_address: { type: String, required: true },
    port: { type: Number, required: true },
    connection_url: { type: String, required: true },
    location: { type: String, required: true },
    resolution: { type: String, required: true },
    fps: { type: Number, required: true },
    status: { type: String, enum: Object.values(CameraStatus), default: CameraStatus.ACTIVE },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true,
    // Convert timestamps to camelCase
    toJSON: { transform: transformResponse },
    toObject: { transform: transformResponse },
  }
);

function transformResponse(doc: any, ret: any) {
  return {
    camera_id: ret._id, // Use MongoDB ObjectId as camera_id
    camera_code: ret.camera_id, // Keep stored camera_code
    ip_address: ret.ip_address,
    port: ret.port,
    connection_url: ret.connection_url,
    location: ret.location,
    resolution: ret.resolution,
    fps: ret.fps,
    status: ret.status,
    created_at: ret.created_at, // Convert to camelCase
    updated_at: ret.updated_at, // Convert to camelCase
  };
}


export const CameraModel = model<ICamera>("Camera", cameraSchema);