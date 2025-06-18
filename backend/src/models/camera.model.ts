import { Schema, model } from "mongoose";
import { ICamera } from "../interfaces/camera.interface";
import { CameraStatus } from "../enums/camera.enum";




const CameraSchema = new Schema<ICamera>(
  {
    _id: { type: Schema.Types.ObjectId, auto: true },
    camera_code: { type: String, required: true, unique: true, immutable: true },
    camera_name: { type: String, required: true },
    ip_address: { type: String, required: true, unique: true },
    port: { type: Number, required: true },
    connection_string: { type: String, required: true, unique: true },
    resolution: { type: String, required: true },
    fps: { type: Number, required: true },
    location_id: { type: Schema.Types.ObjectId, ref: "Location", required: true },
    status: { type: String, enum: Object.values(CameraStatus), default: CameraStatus.ACTIVE },
    created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { 
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false
  }
);

export const CameraModel = model<ICamera>("Camera", CameraSchema);