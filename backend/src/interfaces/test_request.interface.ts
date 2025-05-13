import { Types } from "mongoose";
import { IDoctorInfor } from "./appointment.interface";
import { IPatient } from "./patient.interface";

export type IPatientInfor = Omit<
    IPatient,
    | "medical_record_code"
    | "createdAt"
    | "createdBy"
    | "updatedAt"
    | "updatedBy"
>;

export interface ITestRequest {
    id_external_system: string;
    test_request_code: string;
    request_date: Date;
    test_request_test_list_array: Types.ObjectId[];
    doctor_infor: IDoctorInfor;
    patient_infor: IPatientInfor;
    priority: string;
    status: string;
    notes?: string;
    medical_record_code?: string;
    createdAt: Date;
    createdBy?: Types.ObjectId;
    updatedAt: Date;
    updatedBy?: Types.ObjectId;
}
