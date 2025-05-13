import {
    object,
    string,
    array,
    date,
    enum as zenum,
    coerce,
    TypeOf,
    union,
    boolean,
  } from "zod";
  
  export const CreatePersonSchema = object({
    person_name: string({ required_error: "Name is required" }),
    email: string({ required_error: "Email is required" }),
    birth_date: date({ required_error: "Birth date is required" }),
    phone_number: string({ required_error: "Phone is required" }),
  });
  
  export const UpdatePersonSchema = object({
    detail_person: object({
      person_id: string(),
      person_name: string(),
      email: string(),
      birth_date: date(),
      phone_number: string(),
    }).optional(),
  });
  
  export const ChangePersonStatusSchema = object({
    status: boolean({ required_error: "Status is required" }),
  });
  
  export const ChangeManyPersonStatusSchema = object({
    personIds: array(string()).min(1, "At least one person is required"),
    status: boolean({ required_error: "Status is required" }),
  });
  