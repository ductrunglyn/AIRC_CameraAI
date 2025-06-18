import { Schema, model } from "mongoose";
import { IPerson } from "../interfaces/person.interface";
import { Gender } from "../enums/gender.enum";
const PersonSchema = new Schema<IPerson>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        person_code: { type: String, required: true, unique: true, immutable: true },
        full_name: { type: String, required: true },
        birth_date: { type: Date, required: true },
        gender: { type: String, enum: Object.values(Gender), required: true },
        position_id: { type: Schema.Types.ObjectId, ref: "Position", required: true },
        phone_number: { type: String, required: true, unique: true },
        email: { type: String, required: true, unique: true },
        address: { type: String, required: true },
        latest_image_version: { type: Number, required: true },
        created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    },  
    { 
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const PersonModel = model<IPerson>("Person", PersonSchema);
