import { Request, Response } from "express";
import { WorkstationService } from "../services/workstation.service";
import {
    CreateWorkstationSchema,
    UpdateWorkstationSchema,
} from "../validation/workstation.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";

export class WorkstationController {
    private readonly workstationService: WorkstationService;

    constructor() {
        this.workstationService = new WorkstationService();
    }

    createWorkstation = async (req: Request, res: Response) => {
        const userId = req.userData.userId;
        const workstationData = CreateWorkstationSchema.parse(req.body);

        const workstation = await this.workstationService.createWorkstation(
            userId,
            workstationData
        );

        res.status(201).json({
            message: "Workstation created successfully",
            success: true,
            data: workstation,
        });
    };

    createWorkstationFromConsole = async (req: Request, res: Response) => {
        const keyData = req.keyData;
        const workstationData = CreateWorkstationSchema.parse(req.body);

        const workstation =
            await this.workstationService.createWorkstationFromConsole(
                keyData,
                workstationData
            );

        res.status(201).json({
            message: "Workstation created successfully",
            success: true,
            data: workstation,
        });
    };

    listAllWorkstations = async (req: Request, res: Response) => {
        const workstations =
            await this.workstationService.listAllWorkstations();

        res.status(200).json({
            data: workstations,
            success: true,
        });
    };

    getWorkstationById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)
        const workstation = await this.workstationService.getWorkstationById(
            id
        );

        if (!workstation) {
            throw new NotFoundError("Workstation not found");
        }

        res.status(200).json({
            data: workstation,
            success: true,
        });
    };

    updateWorkstation = async (req: Request, res: Response) => {
        const userId = req.userData.userId;
        const { id } = idSchema.parse(req.params)
        const workstationData = UpdateWorkstationSchema.parse(req.body);

        const workstation = await this.workstationService.updateWorkstation(
            userId,
            id,
            workstationData
        );

        if (!workstation) {
            throw new NotFoundError("Workstation not found");
        }

        res.status(200).json({
            message: "Workstation updated successfully",
            success: true,
            data: workstation,
        });
    };

    deleteWorkstation = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const deletedWorkstation =
            await this.workstationService.deleteWorkstation(id);

        if (!deletedWorkstation) {
            throw new NotFoundError("Workstation not found");
        }

        res.status(200).json({
            message: "Workstation deleted successfully",
            success: true,
        });
    };

    activateWorkstation = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.body);

        const updatedWorkstation =
            await this.workstationService.activateWorkstation(id);

        res.status(200).json({ success: true, data: updatedWorkstation });
    };
}