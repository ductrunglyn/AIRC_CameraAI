import { z } from "zod";
import { Gender } from "../enums/gender.enum";
import {
  TestRequestPriority,
  TestRequestStatus,
} from "../enums/test-request.enum";
import { Types } from "mongoose";

export const CreateTestRequestSchema = z.object({
  test_request: z.object({
    id_external_system: z.string().optional(),
    doctor_infor: z.object({
      doctor_name: z.string({
        required_error: "Doctor name is required",
      }),
      department: z.string({ required_error: "Department is required" }),
      doctoral_degree: z.string().optional(),
      diagnostic: z.string({ required_error: "Diagnostic is required" }),
    }),
    patient_infor: z.object({
      patient_code: z.string().optional(),
      patient_name: z.string({
        required_error: "Patient name is required",
      }),
      dob: z.coerce.date({ required_error: "Date of birth is required" }),
      gender: z.enum(Object.values(Gender) as [Gender, ...Gender[]], {
        required_error: "Gender is required",
      }),
      address: z.string({ required_error: "Address is required" }),
      phone: z.string().optional(),
      insurance_info: z.object({
        number_insurance: z.string({
          required_error: "Insurance number is required",
        }),
        start_date: z.coerce.date({
          required_error: "Start date is required",
        }),
        end_date: z.coerce.date({
          required_error: "End date is required",
        }),
      }),
      // status: z
      //     .enum(
      //         Object.values(TestRequestStatus) as [
      //             TestRequestStatus,
      //             ...TestRequestStatus[]
      //         ]
      //     )
      //     .optional(),
    }),
    priority: z
      .enum(
        Object.values(TestRequestPriority) as [
          TestRequestPriority,
          ...TestRequestPriority[]
        ]
      )
      .optional(),
    medical_record_code: z.string().optional(),
  }),
  test_lists: z
    .array(
      z.string().refine((val) => Types.ObjectId.isValid(val), {
        message: "Invalid ObjectId",
      })
    )
    .min(1, "At least one test is required"),
});
