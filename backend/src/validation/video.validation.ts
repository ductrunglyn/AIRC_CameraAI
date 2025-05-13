import { Types } from "mongoose";
import { object, string, TypeOf, array, number } from "zod";

// Camera Schema
const CameraSchema = object({
  camera_id: string().optional(),
  location: string().optional(),
  updated_at: string().datetime().optional(),
}); 

// Person Schema
const PersonSchema = object({
  person_id: string().optional(),
  full_name: string().optional(),
  position: string().optional(),
  lastest_image_version: number().optional(),
  updated_at: string().datetime().optional(),
  behavior: array(string()).optional(),
  timestamps: array(string()).optional(),
});

// Video Update Schema
export const UpdateVideoSchema = object({
  camera: CameraSchema.optional(),
  start_time: string().datetime().optional(),
  end_time: string().datetime().optional(),
  video_url: string().url().optional(),
  person_list: array(PersonSchema).optional(),
});
export type UpdateVideoInput = TypeOf<typeof UpdateVideoSchema>;