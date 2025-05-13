import bcrypt from "bcryptjs";
import { Request, Response } from "express";

import BadRequestError from "../errors/bad-request.error";
import NotFoundError from "../errors/not-found.error";

import { RoleService } from "../services/role.service";
import { PersonService } from "../services/person.service";

import {
    CreatePersonSchema,
    UpdatePersonSchema,
} from "../validation/person.validation";
import { idSchema } from "../validation/objectid.validation";

export class PersonController {
    private readonly personService: PersonService;
    private readonly roleService: RoleService;

    constructor() {
        this.personService = new PersonService();
        this.roleService = new RoleService();
    }

    // createPerson = async (req: Request, res: Response) => {
    //     const validatedData = CreatePersonSchema.parse(req.body);
    //     const personId = req.userData?.userId;

    //     const newPerson = await this.personService.createPerson(
    //         personId,
    //         validatedData
    //     );

    //     res.status(201).json({
    //         message: "Person created successfully",
    //         success: true,
    //         data: newPerson,
    //     });
    // };

    getPersonById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const person = await this.personService.getPersonById(id);

        res.status(200).json({
            data: person,
            success: true,
        });
    };

    listAllPersons = async (req: Request, res: Response) => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, persons } = await this.personService.listAllPersons(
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

    // updatePerson = async (req: Request, res: Response) => {
    //     const validatedData = UpdatePersonSchema.parse(req.body);

    //     const { id } = idSchema.parse(req.params)
    //     const personId = req.userData?.userId;

    //     const updatedPerson = await this.personService.updatePerson(
    //         personId,
    //         id,
    //         validatedData
    //     );

    //     res.status(200).json({
    //         message: "Person updated successfully",
    //         success: true,
    //         data: updatedPerson,
    //     });
    // };
}
