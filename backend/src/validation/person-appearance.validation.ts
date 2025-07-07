import { Types } from "mongoose";
import { object, string, TypeOf, array, number, boolean } from "zod";

// Person Schema
const PersonSchema = object({
  person_code: string().optional(),
  full_name: string().optional(),
  position: string().optional(),
  latest_image_version: number().optional(),
  person_last_updated_at: string().datetime().optional(),
});

// Severity Schema
const SeveritySchema = object({
  severity_id: string().optional(),
  severity_code: string().optional(),
  severity_name: string().optional(),
  level: number().optional(),
  severity_last_updated_at: string().datetime().optional(),
});

// Behavior Schema
const BehaviorSchema = object({
  behavior_id: string().optional(),
  behavior_code: string().optional(),
  behavior_name: string().optional(),
  behavior_last_updated_at: string().datetime().optional(),
  is_abnormal: boolean().optional(),
  severity: SeveritySchema.optional(),
});

// Appearance Schema
const AppearanceSchema = object({
  start_time: string().datetime().optional(),
  end_time: string().datetime().optional(),
  behaviors: array(string()).optional(),
});

// Person Appearance Create Schema
export const CreatePersonAppearanceSchema = object({
  video_id: string().optional(),
  person_id: string().optional(),
  capture_image_ids: array(string()).optional(),
  person_info: PersonSchema.optional(),
  appearances: array(AppearanceSchema).optional(),
});

export const UpdatePersonAppearanceSchema = object({
  appearances: array(AppearanceSchema).nonempty(),
});

// Video Update Schema
// export const UpdatePersonAppearanceSchema = object({
//   video_id: string().optional(),
//   person_id: string().optional(),
//   capture_image_ids: array(string()).optional(),
//   person_info: PersonSchema.optional(),
//   appearances: array(AppearanceSchema).optional(),
// });

// Video Update Metadata Schema
// export const UpdatePersonAppearanceMetadataSchema = object({
//   video_url: string({ required_error: "Video URL is required" }).url(),
//   person_list: array(string({ required_error: "Person IDs is required" })),
//   end_time: string({ required_error: "End time is required" }).datetime(),
// });

