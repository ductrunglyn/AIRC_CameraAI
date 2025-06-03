import { z } from "zod";
import { PersonRepository } from "../repositories/person.repository";
import { CreatePersonSchema } from "../validation/person.validation";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import BadGatewayError from "../errors/bad-gateway.error";
import BadRequestError from "../errors/bad-request.error";
import { Gender } from "../enums/gender.enum";
import { Types } from "mongoose";

export class PersonService {
  private readonly personRepository: PersonRepository;

  constructor() {
    this.personRepository = new PersonRepository();
  }

  getAllPersons = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.person_code) {
      filter.person_code = { $regex: filterParams.person_code, $options: "i" };
    }

    if (filterParams.full_name) {
      filter.full_name = { $regex: filterParams.full_name, $options: "i" };
    }

    if (filterParams.birth_date) {
      filter.birth_date = new Date(filterParams.birth_date);
    }
    
    if (filterParams.gender && Object.values(Gender).includes(filterParams.gender as Gender)) {
        filter.gender = filterParams.gender as Gender;
    }

    if (filterParams.position_id) {
      filter.position_id = new Types.ObjectId(filterParams.position_id);
    }

    if (filterParams.phone_number) {
      filter.phone_number = { $regex: filterParams.phone_number, $options: "i" };
    }
    
    if (filterParams.email) {
      filter.email = { $regex: filterParams.email, $options: "i" };
    }

    if (filterParams.address) {
      filter.address = { $regex: filterParams.address, $options: "i" };
    }

    if (filterParams.latest_image_version) {
      filter.latest_image_version = filterParams.latest_image_version;
    }

    const total = await this.personRepository.count(filter);
    const persons = await this.personRepository.findAll(filter, page, limit);
    return { total, persons };
  };

  getPersonById = async (id: string) => {
    const person = await this.personRepository.findById(id);
    if (!person) {
      throw new NotFoundError("Person not found");
    }
    return person;
  };

  createPerson = async (userId: any, personData: z.infer<typeof CreatePersonSchema>) => {
    const { person_code, birth_date, position_id, email, phone_number } = personData;

    const existingPersonCode = await this.personRepository.findPersonByCode(person_code);
    if (existingPersonCode) {
      throw new ConflictError("Person code already exists");
    }

    const existingPhoneNumber = await this.personRepository.findPersonByPhoneNumber(phone_number);
    if (existingPhoneNumber) {
      throw new ConflictError("Phone number already exists");
    }

    const existingEmail = await this.personRepository.findPersonByEmail(email);
    if (existingEmail) {
      throw new ConflictError("Email already exists");
    }
    
    return await this.personRepository.create({
      ...personData,
      birth_date: new Date(birth_date),
      position_id: new Types.ObjectId(position_id),
      created_by: userId,
    });
  };

  updatePerson = async (userId: any, id: string, personData: any) => {
    if (personData.person_code) {
      const existingPersonCode = await this.personRepository.findPersonByCode(personData.person_code);
      if (existingPersonCode && !existingPersonCode._id.equals(id)) {
        throw new ConflictError("Person code already exists");
      }
    }
    
    if (personData.phone_number) {
        const existingPhoneNumber = await this.personRepository.findPersonByPhoneNumber(personData.phone_number);
        if (existingPhoneNumber && !existingPhoneNumber._id.equals(id)) {
          throw new ConflictError("Phone number already exists");
        }
      }

    if (personData.email) {
      const existingEmail = await this.personRepository.findPersonByEmail(personData.email);
      if (existingEmail && !existingEmail._id.equals(id)) {
        throw new ConflictError("Email already exists");
      }
    }

    return await this.personRepository.updateById(id, {
      ...personData,
      updatedBy: userId,
    });
  };

  deletePerson = async (id: string) => {
    const person = await this.personRepository.findById(id);
    
    if (!person) {
      throw new NotFoundError("Person not found");
    }

    return await this.personRepository.deleteById(id);
  };
}
