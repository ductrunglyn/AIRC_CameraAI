import { number, object, string } from "zod";

export const CreateImageSchema = object({
    person_id: string({ required_error: "Person ID is required" }),
    version: number({ required_error: "Version is required" }),
    public_id: string({ required_error: "Public ID is required" }),
    url: string({ required_error: "URL is required" }),
});

export const UpdateImageSchema = CreateImageSchema.partial();
