import { Types } from "mongoose";

export interface IInsuranceInfo {
  number_insurance: string;
  start_date: Date;
  end_date: Date;
}

export interface IPatient {
  patient_code?: string;
  patient_name: string;
  dob: Date;
  gender: string;
  address: string;
  phone?: string;
  insurance_info?: IInsuranceInfo;
  medical_record_code: string[];
  createdAt: Date;
  createdBy?: Types.ObjectId;
  updatedAt: Date;
  updatedBy?: Types.ObjectId;
}
