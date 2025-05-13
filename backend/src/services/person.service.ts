
import NotFoundError from "../errors/not-found.error";

import { PersonRepository } from "../repositories/person.repository";

import {
    CreatePersonSchema,
    UpdatePersonSchema,
} from "../validation/person.validation";
import ConflictError from "../errors/conflict.error";
import { z } from "zod";

export class PersonService {
    private readonly personRepository: PersonRepository;
    // private readonly roleRepository: RoleRepository;

    constructor() {
        this.personRepository = new PersonRepository();
        // this.roleRepository = new RoleRepository();
    }

    // createPerson = async (
    //     personId: any,
    //     data: z.infer<typeof CreatePersonSchema>
    // ) => {
    //     const existingPerson = await this.personRepository.findPersonByEmail(
    //         data.email
    //     );

    //     if (existingPerson) {
    //         throw new ConflictError("Email already exists");
    //     }

    //     return await this.personRepository.create({
    //         person_name: data.person_name,
    //         birth_date: data.birth_date,
    //         email: data.email,
    //         phone_number: data.phone_number,
    //         updated_at: new Date(),
    //         created_at: new Date(),
    //     });
    // };

    getPersonById = async (id: string) => {
        const person = await this.personRepository.findById(id).populate("file_ids");
        if (!person) {
            throw new NotFoundError("Person not found");
        }
        return person;
    };

    listAllPersons = async (filterParams: any, page: number, limit: number) => {
        const total = await this.personRepository.count();
        console.log(total);

        const persons = await this.personRepository.findAll(filterParams, page, limit);

        return { total, persons };
    };

    // updatePerson = async (
    //     personId: any,
    //     id: string,
    //     data: z.infer<typeof UpdatePersonSchema>
    // ) => {

    //     const updatedPerson = await this.personRepository.updateById(id, {
    //         ...data,
    //         updatedBy: personId,
    //     });

    //     if (!updatedPerson) {
    //         throw new NotFoundError("Person not found");
    //     }

    //     return updatedPerson;
    // };

    // changePersonStatus = async (personId: any, id: string, status: boolean) => {
    //     const updatedPerson = await this.personRepository.updateById(id, {
    //         status,
    //         updatedBy: personId,
    //     });

    //     if (!updatedPerson) {
    //         throw new NotFoundError("Person not found");
    //     }

    //     return updatedPerson;
    // };

    // changeManyPersonStatus = async (
    //     personId: any,
    //     ids: string[],
    //     status: boolean
    // ) => {
    //     return await this.personRepository.updateByIds(ids, {
    //         status,
    //         updatedBy: personId,
    //     });
    // };
}
