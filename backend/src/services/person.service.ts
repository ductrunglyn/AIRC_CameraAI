import { z } from "zod";
import { PersonRepository } from "../repositories/person.repository";
import { CreatePersonSchema } from "../validation/person.validation";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import BadGatewayError from "../errors/bad-gateway.error";
import BadRequestError from "../errors/bad-request.error";
import { Gender } from "../enums/gender.enum";
import { Types } from "mongoose";
import dayjs from "dayjs";

const SQLParser = require("@synatic/noql");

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

    // if (filterParams.birth_date) {
    //   filter.birth_date = new Date(filterParams.birth_date);
    // }

    if (filterParams.birth_date) {
      const input = filterParams.birth_date.trim();
      let start: Date | null = null;
      let end: Date | null = null;
    
      const fullDate = /^(\d{2})\/(\d{2})\/(\d{4})$/;
      const monthYear = /^(\d{2})\/(\d{4})$/;
      const yearOnly = /^(\d{4})$/;
      const dayMonth = /^(\d{2})\/(\d{2})$/;
    
      if (fullDate.test(input)) {
        const [_, day, month, year] = input.match(fullDate)!;
        const base = dayjs(`${year}-${month}-${day}`);
        start = base.startOf('day').toDate();
        end = base.endOf('day').toDate();
        filter.birth_date = { $gte: start, $lte: end };
      } else if (monthYear.test(input)) {
        const [_, month, year] = input.match(monthYear)!;
        const base = dayjs(`${year}-${month}-01`);
        start = base.startOf('month').toDate();
        end = base.endOf('month').toDate();
        filter.birth_date = { $gte: start, $lte: end };
      } else if (yearOnly.test(input)) {
        const [_, year] = input.match(yearOnly)!;
        const base = dayjs(`${year}-01-01`);
        start = base.startOf('year').toDate();
        end = base.endOf('year').toDate();
        filter.birth_date = { $gte: start, $lte: end };
      } else if (dayMonth.test(input)) {
        const [_, day, month] = input.match(dayMonth)!;
        filter.$expr = {
          $and: [
            { $eq: [{ $dayOfMonth: "$birth_date" }, parseInt(day)] },
            { $eq: [{ $month: "$birth_date" }, parseInt(month)] },
          ],
        };
      }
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
    const persons = await this.personRepository.findAll(filter, page, limit).populate("position_id", "position_code position_name");
    const personsWithPosition = persons.map(person => {
      const per = person.toObject ? person.toObject() : person;
    
      let position_display = null;
      let position_code = null;
      let position_name = null;
    
      if (
        per.position_id &&
        typeof per.position_id === 'object' &&
        'position_code' in per.position_id &&
        'position_name' in per.position_id
      ) {
        position_code = per.position_id.position_code;
        position_name = per.position_id.position_name;
        position_display = `${position_code} - ${position_name}`;
      } else { position_display = "Position does not exist or has been deleted."; }
    
      return {
        ...per,
        position_id: per.position_id && per.position_id._id ? per.position_id._id : per.position_id,
        position_display
      };
    });
    
    return { total, persons: personsWithPosition };
  };

  getPersonById = async (id: string) => {
    const person = await this.personRepository.findById(id);
    if (!person) {
      throw new NotFoundError("Person not found");
    }
    return person;
  };

  getPersonDropdown = async () => {
    const persons = await this.personRepository.findAll({}, 1, 1000000);
    return persons.map(person => ({
      _id: person._id,
      person_display: `${person.person_code} - ${person.full_name}`,
    }));
  };

  createPerson = async (userId: any, personData: z.infer<typeof CreatePersonSchema>) => {
    const { person_code, birth_date, position_id, email, phone_number } = personData;

    const existingPersonCode = await this.personRepository.findPersonByCode(person_code);
    if (existingPersonCode) {
      throw new ConflictError("Person code already exists");
    }

    // const existingPhoneNumber = await this.personRepository.findPersonByPhoneNumber(phone_number);
    // if (existingPhoneNumber) {
    //   throw new ConflictError("Phone number already exists");
    // }

    // const existingEmail = await this.personRepository.findPersonByEmail(email);
    // if (existingEmail) {
    //   throw new ConflictError("Email already exists");
    // }
    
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
    
    // if (personData.phone_number) {
    //     const existingPhoneNumber = await this.personRepository.findPersonByPhoneNumber(personData.phone_number);
    //     if (existingPhoneNumber && !existingPhoneNumber._id.equals(id)) {
    //       throw new ConflictError("Phone number already exists");
    //     }
    //   }

    // if (personData.email) {
    //   const existingEmail = await this.personRepository.findPersonByEmail(personData.email);
    //   if (existingEmail && !existingEmail._id.equals(id)) {
    //     throw new ConflictError("Email already exists");
    //   }
    // }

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

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "people") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.personRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.personRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.personRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.personRepository.aggregate([
          ...parsed.pipeline,
          { $count: "count" },
        ]);
        total = countObj?.count || 0;
      }
    } catch (exp) {
      console.error(exp);
      return { total, data };
    } finally {
      return { total, data };
    }
  };
}
