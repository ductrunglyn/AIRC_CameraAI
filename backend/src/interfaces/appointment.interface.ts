import { Types } from "mongoose";

export interface IDoctorInfor {
  doctor_name: string;
  department: string;
  doctoral_degree?: string;
  diagnostic?: string;
}

export interface IAppointment {
  doctor_infor: IDoctorInfor;
  appointment_time: Date;
  appointment_date: Date;
  status: string;
  createdAt: Date;
  createdBy: Types.ObjectId;
  updatedAt: Date;
  updatedBy: Types.ObjectId;
  medical_record_code: string;
  test_request_code: string[];
}
