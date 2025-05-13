import { Types } from "mongoose";

export interface IMedicalRecord {
  medical_record_code: string;
  diagnosis: string;
  allergies: string;
  createdAt: Date;
  createdBy: Types.ObjectId;
  updatedAt: Date;
  updatedBy: Types.ObjectId;
  patient_code: string;
}
