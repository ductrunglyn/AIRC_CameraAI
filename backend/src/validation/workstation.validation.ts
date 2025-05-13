import { object, string, enum as zenum } from "zod";

export const CreateWorkstationSchema = object({
    name: string({ required_error: "Name is required" }),
    workstation_link: string({ required_error: "Workstation link is required" }),
});

export const UpdateWorkstationSchema = object({
    name: string().optional(),
    workstation_link: string().optional(),
    status: zenum(["ACTIVE", "INACTIVE", "PENDING"]).optional(),
});