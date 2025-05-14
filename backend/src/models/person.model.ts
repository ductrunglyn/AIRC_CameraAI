import { Schema, model } from "mongoose";
import { IPerson } from "../interfaces/person.interface";

const PersonSchema = new Schema<IPerson>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        person_id: { type: String, required: [true, "Person code is required"] },
        full_name: { type: String, required: [true, "Name is required"] },
        birth_date: { type: Date, required: [true, "Birth date is required"] },
        email: { type: String, required: [true, "Email is required"] },
        phone_number: { type: String, required: [true, "Phone is required"] },
        address: { type: String, required: true },
        position: { type: String, required: true },
        lastest_img_version: { type: Number, required: true },
        created_at: { type: Date, default: Date.now },
        updated_at: { type: Date, default: Date.now },
    },
    { collection: "persons" }
);

export const PersonModel = model<IPerson>("Person", PersonSchema);
