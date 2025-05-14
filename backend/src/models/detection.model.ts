import { Schema, model } from "mongoose";
import { IDetection } from "../interfaces/detection.interface";
import { VideoModel } from "./video.model";

// const detectionSchema = new Schema<IDetection>(
//     {
//         _id: { type: Schema.Types.ObjectId, ref: "detections", default: null },
//         camera: { type: Object, required: true },
//         id_video: { type: Schema.Types.ObjectId, ref: VideoModel, required: true },
//         detection_time: { type: Date, required: true },
//         bounding_box: { type: [Number], required: false },
//         confidence: { type: Number, required: true },
//         persons: { type: [Object], required: false },
        
//     },
//     {   timestamps: true, 
//         toJSON: { virtuals: true }, // Enable virtuals when using `.toJSON()`
//         toObject: { virtuals: true } // Enable virtuals when using `.toObject()`
//      }
// );

const detectionSchema = new Schema<IDetection>(
    {
      camera: { type: Schema.Types.ObjectId, ref: "Camera", required: true },
      id_video: { type: Schema.Types.ObjectId, ref: "Video", required: true },
    //   persons: [{ type: Schema.Types.ObjectId, ref: "Person" }], // Lưu danh sách ID của những người xuất hiện trong video
    },
    { timestamps: true }
  );
  


export const DetectionModel = model<IDetection>("Detection", detectionSchema);