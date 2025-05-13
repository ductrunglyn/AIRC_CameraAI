import { FilterQuery } from "mongoose";
import { IPerson } from "../interfaces/person.interface";
import { PersonModel } from "../models/person.model";
import { BaseRepository } from "./base.repository";

export class PersonRepository extends BaseRepository<IPerson> {
    constructor() {
        super(PersonModel);
    }

    // override findAll(
    //     filter?: FilterQuery<IPerson>,
    //     page?: number,
    //     limit?: number
    // ) {
    //     return super.findAll(filter, page, limit, );
    // }

    // findPersonWithPasswordById(id: string) {
    //     return PersonModel.findById(id).select("+password");
    // }

    // findPersonByEmail(email: string) {
    //     return PersonModel.findOne({ email });
    // }

    // private findExtendedPerson(
    //     filter: FilterQuery<IPerson>,
    //     includePassword: boolean,
    //     activeOnly: boolean
    // ) {
    //     const match = activeOnly ? { status: true } : {};
    //     const options = includePassword ? { select: "+password" } : {};
    //     return PersonModel.findOne(filter, {}, options).populate({
    //         path: "roles",
    //         match,
    //         populate: {
    //             path: "permissions",
    //             match,
    //         },
    //     });
    // }

    // findExtendedPersonById(
    //     id: string,
    //     includePassword: boolean = false,
    //     activeOnly: boolean = false
    // ) {
    //     return this.findExtendedPerson({ _id: id }, includePassword, activeOnly);
    // }

    // findExtendedPersonByPersonname(
    //     personname: string,
    //     includePassword: boolean = false,
    //     activeOnly: boolean = false
    // ) {
    //     return this.findExtendedPerson({ personname }, includePassword, activeOnly);
    // }

    // findPersonByPersonname(personname: string) {
    //     return PersonModel.findOne({ personname });
    // }

    // findPersonByRefreshToken(refreshToken: string) {
    //     return PersonModel.findOne({ refreshToken, status: true });
    // }

    // updatePersonRefreshToken(id: string, refreshToken: string) {
    //     return PersonModel.findByIdAndUpdate(
    //         id,
    //         { refreshToken },
    //         { timestamps: false }
    //     );
    // }
}
