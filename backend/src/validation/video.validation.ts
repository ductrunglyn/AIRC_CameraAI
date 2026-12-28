import { Types } from "mongoose";
import { object, string, TypeOf, array, number } from "zod";

// Location Schema
const LocationSchema = object({
  location_id: string().optional(),
  location_code: string().optional(),
  location_name: string().optional(),
  location_last_updated_at: string().datetime().optional(),
});

// Camera Schema
const CameraSchema = object({
  camera_id: string().optional(),
  camera_code: string().optional(),
  camera_name: string().optional(),
  camera_last_updated_at: string().datetime().optional(),
  location: LocationSchema.optional(),
});


// Video Create Schema
export const CreateVideoSchema = object({
  video_url: string().url().optional(),
  person_ids: array(string()).optional(),
  start_time: string().datetime().optional(),
  end_time: string().datetime().optional(),
  camera: CameraSchema.optional(),
  location: LocationSchema.optional(),
});

// Video Update Schema
export const UpdateVideoSchema = object({
  video_url: string().url().optional(),
  person_ids: array(string()).optional(),
  camera: CameraSchema.optional(),
  start_time: string().datetime().optional(),
  end_time: string().datetime().optional(),
});

// Video Update Metadata Schema
export const UpdateVideoMetadataSchema = object({
  video_url: string({ required_error: "Video URL is required" }).url(),
  person_list: array(string({ required_error: "Person IDs is required" })),
  end_time: string({ required_error: "End time is required" }).datetime(),
  // Kích thước thật của video trên Cloudinary. Thiếu trường này trong schema thì
  // zod lặng lẽ loại bỏ nó khỏi body, và script dọn theo dung lượng phải hỏi
  // Cloudinary từng video một để biết xoá bao nhiêu là đủ.
  video_bytes: number().optional(),
});

