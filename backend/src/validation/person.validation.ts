import { object, string, array, date, number } from "zod";
  
  export const CreatePersonSchema = object({
    person_code: string({ required_error: "Person code is required" }),
    full_name: string({ required_error: "Full name is required" }),
    email: string({ required_error: "Email is required" }),
    birth_date: string({ required_error: "Birth date is required" }),
    gender: string({ required_error: "Gender is required" }),
    position_id: string({ required_error: "Position is required" }),
    phone_number: string({ required_error: "Phone number is required" }),
    address: string({ required_error: "Address is required" }),
    latest_image_version: number().optional(),
  });
  
  export const UpdatePersonSchema = CreatePersonSchema.partial();
  