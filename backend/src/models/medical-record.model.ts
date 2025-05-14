import { Schema, model } from "mongoose";
import { IMedicalRecord } from "../interfaces/medical-record.interface";
import { PatientModel } from "./patient.model";

const medicalRecordSchema = new Schema<IMedicalRecord>(
    {
        medical_record_code: {
            type: String,
            required: [true, "Medical record code is required"],
            unique: true,
        },
        diagnosis: { type: String, required: [true, "Diagnosis is required"] },
        allergies: { type: String, required: [true, "Allergies is required"] },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        patient_code: {
            type: String,
            required: [true, "Patient code is required"],
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

medicalRecordSchema.virtual("patient", {
    ref: "Patient",
    localField: "patient_code",
    foreignField: "patient_code",
    justOne: true,
});

export const MedicalRecordModel = model<IMedicalRecord>(
    "MedicalRecord",
    medicalRecordSchema
);
