import { object, string } from "zod";

export const CreateBehaviorSchema = object({
    behavior_code: string({ required_error: "Behavior code is required" }),
    behavior_name: string({ required_error: "Behavior name is required" }),
    description: string().optional(),
});

export const UpdateBehaviorSchema = CreateBehaviorSchema.partial();
