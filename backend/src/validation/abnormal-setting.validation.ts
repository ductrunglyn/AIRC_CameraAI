import { object, string, array, date, number } from "zod";
  
  export const CreateAbnormalSettingSchema = object({
    location_id: string({ required_error: "Location is required" }),
    behavior_id: string({ required_error: "Behavior is required" }),
    severity_id: string({ required_error: "Severity is required" }),
    description: string().optional(),
  });
  
  export const UpdateAbnormalSettingSchema = CreateAbnormalSettingSchema.partial();
  