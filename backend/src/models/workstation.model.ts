import { Schema, model } from "mongoose";
import { IWorkstation } from "../interfaces/workstation.interface";
import { WorkstationStatus } from "../enums/workstation.enum";

const workstationSchema = new Schema<IWorkstation>(
    {
        name: {
            type: String,
            required: [true, "Name Workstation is required"],
            unique: true,
        },
        workstation_link: {
            type: String,
            required: [true, "Workstation link is required"],
            unique: true,
        },
        status: {
            type: String,
            enum: Object.values(WorkstationStatus),
            default: WorkstationStatus.ACTIVE,
        },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },
    { timestamps: true }
);

export const WorkstationModel = model<IWorkstation>(
    "Workstation",
    workstationSchema
);
