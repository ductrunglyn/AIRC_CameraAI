import { Schema, model } from "mongoose";
import { IInsuranceInfo, IPatient } from "../interfaces/patient.interface";

const insuranceInfoSchema = new Schema<IInsuranceInfo>(
    {
        number_insurance: {
            type: String,
            required: [true, "Number insurance is required"],
        },
        start_date: { type: Date, required: [true, "Start date is required"] },
        end_date: { type: Date, required: [true, "End date is required"] },
    },
    { _id: false }
);

const patientSchema = new Schema<IPatient>(
    {
        patient_code: {
            type: String,
            required: [true, "Patient code is required"],
            unique: true,
        },
        patient_name: {
            type: String,
            required: [true, "Patient name is required"],
        },
        dob: { type: Date, required: [true, "Date of birth is required"] },
        gender: {
            type: String,
            enum: ["Male", "Female", "Other"],
            required: [true, "Gender is required"],
        },
        address: { type: String, required: [true, "Address is required"] },
        phone: { type: String, required: [true, "Phone number is required"] },
        insurance_info: { type: insuranceInfoSchema, default: null },
        medical_record_code: [{
            type: String,
            required: [true, "Medical record code is required"],
        }],
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

patientSchema.virtual("medical_records", {
    ref: "MedicalRecord",
    localField: "medical_record_code",
    foreignField: "medical_record_code",
    justOne: false,
});

export const PatientModel = model<IPatient>("Patient", patientSchema);
