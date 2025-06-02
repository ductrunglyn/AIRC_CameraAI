import { FilterQuery } from "mongoose";
import { IPerson } from "../interfaces/person.interface";
import { PersonModel } from "../models/person.model";
import { BaseRepository } from "./base.repository";

export class PersonRepository extends BaseRepository<IPerson> {
    constructor() {
        super(PersonModel);
    }

    findPersonByCode(person_code: string) {
        return PersonModel.findOne({ person_code });
    }

    findPersonByEmail(email: string) {
        return PersonModel.findOne({ email });
    }

    findPersonByPhoneNumber(phone_number: string) {
        return PersonModel.findOne({ phone_number });
    }
}
