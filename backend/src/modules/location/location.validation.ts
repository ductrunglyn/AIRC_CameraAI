import { object, string } from "zod";

export const CreateLocationSchema = object({
    location_code: string({ required_error: "Location code is required" }),
    location_name: string({ required_error: "Location name is required" }),
    description: string().optional(),
});

export const UpdateLocationSchema = CreateLocationSchema.partial();
