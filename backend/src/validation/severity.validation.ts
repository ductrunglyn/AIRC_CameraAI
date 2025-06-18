import { number, object, string } from "zod";

export const CreateSeveritySchema = object({
    severity_code: string({ required_error: "Severity code is required" }),
    severity_name: string({ required_error: "Severity name is required" }),
    level: number({ required_error: "Level is required" }),
    description: string().optional(),
});

export const UpdateSeveritySchema = CreateSeveritySchema.partial();
