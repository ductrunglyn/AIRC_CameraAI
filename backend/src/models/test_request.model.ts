import { Schema, model } from "mongoose";
import {
    IPatientInfor,
    ITestRequest,
} from "../interfaces/test_request.interface";
import { IDoctorInfor } from "../interfaces/appointment.interface";
import { IInsuranceInfo } from "../interfaces/patient.interface";
import {
    TestRequestPriority,
    TestRequestStatus,
} from "../enums/test-request.enum";
import { Gender } from "../enums/gender.enum";
import sequencePlugin from "../utils/sequence-plugin";

const doctorInforSchema = new Schema<IDoctorInfor>(
    {
        doctor_name: {
            type: String,
            required: [true, "Doctor name is required"],
        },
        department: {
            type: String,
            required: [true, "Department is required"],
        },
        doctoral_degree: {
            type: String,
            default: null,
        },
        diagnostic: {
            type: String,
            required: [true, "Diagnostic is required"],
        },
    },
    { _id: false }
);

const insuranceInfoSchema = new Schema<IInsuranceInfo>(
    {
        number_insurance: {
            type: String,
            required: [true, "Insurance number is required"],
        },
        start_date: { type: Date, required: [true, "Start date is required"] },
        end_date: { type: Date, required: [true, "End date is required"] },
    },
    { _id: false }
);

const patientInforSchema = new Schema<IPatientInfor>(
    {
        patient_code: {
            type: String,
            default: null,
        },
        patient_name: {
            type: String,
            required: [true, "Patient name is required"],
        },
        dob: { type: Date, required: [true, "Date of birth is required"] },
        gender: {
            type: String,
            enum: Object.values(Gender),
            required: [true, "Gender is required"],
        },
        address: { type: String, required: [true, "Address is required"] },
        phone: { type: String, default: null },
        insurance_info: { type: insuranceInfoSchema, default: null },
    },
    { _id: false }
);

const testRequestSchema = new Schema<ITestRequest>(
    {
        id_external_system: {
            type: String,
            default: null,
        },
        test_request_code: {
            type: String,
            unique: true,
        },
        request_date: {
            type: Date,
            default: Date.now,
        },
        doctor_infor: { type: doctorInforSchema, required: true },
        patient_infor: { type: patientInforSchema, required: true },
        priority: {
            type: String,
            enum: Object.values(TestRequestPriority),
            default: TestRequestPriority.NORMAL,
        },
        status: {
            type: String,
            enum: Object.values(TestRequestStatus),
            default: TestRequestStatus.NOTPROCESSED,
        },
        notes: { type: String },
        medical_record_code: {
            type: String,
            ref: "MedicalRecord",
            default: null,
        },
        test_request_test_list_array: [
            {
                type: Schema.Types.ObjectId,
                ref: "TestRequestTestList",
            },
        ],
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        updatedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

testRequestSchema.plugin(sequencePlugin, {
    fields: {
        test_request_code: {
            prefix: "TR",
            startWith: "100000001",
        },
    },
});

export const TestRequestModel = model<ITestRequest>(
    "TestRequest",
    testRequestSchema
);
