import { Types } from "mongoose";

export interface IWorkstation {
    name: string;
    workstation_link: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
    createdBy?: Types.ObjectId;
    updatedBy?: Types.ObjectId;
    key_value: string;
}
