import { object, string } from "zod";

export const CreatePositionSchema = object({
    position_code: string({ required_error: "Position code is required" }),
    position_name: string({ required_error: "Position name is required" }),
    description: string().optional(),
});

export const UpdatePositionSchema = CreatePositionSchema.partial();
