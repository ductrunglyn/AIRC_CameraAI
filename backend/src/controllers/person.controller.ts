import { raw, Request, Response } from "express";
import { PersonService } from "../services/person.service";
import { CreatePersonSchema, UpdatePersonSchema } from "../validation/person.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";
import { CreateLocationSchema, UpdateLocationSchema } from "../validation/location.validation";

export class PersonController {
    private readonly personService: PersonService;

    constructor() {
        this.personService = new PersonService();
    }

    getAllPersons = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, persons } = await this.personService.getAllPersons(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: persons,
            success: true,
        });
    };

    getPersonById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const person = await this.personService.getPersonById(id);

        res.status(200).json({
            data: person,
            success: true,
        });
    };

    getPersonDropdown = async (req: Request, res: Response): Promise<void> => {
        const persons = await this.personService.getPersonDropdown();

        res.status(200).json({
            data: persons,
            success: true,
        });
    };
    
    createPerson = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const personData = CreatePersonSchema.parse(req.body);
        const person = await this.personService.createPerson(
            userId,
            personData
        );

        res.status(201).json({
            message: "Person created successfully",
            success: true,
            data: person,
        });
    };

    updatePerson = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        

        const { id } = idSchema.parse(req.params);
        

        const personData = UpdatePersonSchema.parse(req.body);

        const person = await this.personService.updatePerson(
            userId,
            id,
            personData
        );

        if (!person) {
            throw new NotFoundError("Person not found");
        }

        res.status(200).json({
            message: "Person updated successfully",
            success: true,
            data: person,
        });
    };

    deletePerson = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.personService.deletePerson(id);

        res.status(200).json({
            message: "Person deleted successfully",
            success: true,
        });
    };

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.personService.advancedQuery(
        filter,
        page,
        limit
        );
        res
        .status(200)
        .json({
            page,
            limit,
            pages: Math.ceil(total / limit),
            total,
            data: data,
            success: true,
        });
    };
}
