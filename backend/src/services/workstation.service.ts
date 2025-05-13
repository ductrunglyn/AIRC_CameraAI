import { z } from "zod";
import { WorkstationRepository } from "../repositories/workstation.repository";
import {
    CreateWorkstationSchema,
    UpdateWorkstationSchema,
} from "../validation/workstation.validation";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import axios from "axios";
import BadGatewayError from "../errors/bad-gateway.error";
import { KeyDataType } from "../types/express";
import { KeyStatus } from "../enums/key.enum";
import { KeyRepository } from "../repositories/key.repository";
import { Types } from "mongoose";

export class WorkstationService {
    private readonly workstationRepository: WorkstationRepository;
    private readonly keyRepository: KeyRepository;

    constructor() {
        this.workstationRepository = new WorkstationRepository();
        this.keyRepository = new KeyRepository();
    }

    private async validateWorkstationExistence(name: string, link: string) {
        const existingName = await this.workstationRepository.findWorkstationByName(name);
        if (existingName) {
            throw new ConflictError("Workstation name already exists");
        }

        const existingPath = await this.workstationRepository.findWorkstationByLink(link);
        if (existingPath) {
            throw new ConflictError(`Workstation link already exists in ${existingPath.name}`);
        }
    }

    createWorkstation = async (
        userId: string | Types.ObjectId,
        workstationData: z.infer<typeof CreateWorkstationSchema>
    ) => {
        await this.validateWorkstationExistence(workstationData.name, workstationData.workstation_link);

        const objectIdUser = typeof userId === "string" ? new Types.ObjectId(userId) : userId;

        return await this.workstationRepository.create({
            ...workstationData,
            createdBy: objectIdUser,
        });
    };

    createWorkstationFromConsole = async (
        keyData: KeyDataType,
        workstationData: z.infer<typeof CreateWorkstationSchema>
    ) => {
        await this.validateWorkstationExistence(workstationData.name, workstationData.workstation_link);

        const workstation = await this.workstationRepository.create({ ...workstationData, });

        await this.keyRepository.updateByKeyValue(keyData.key_value, {
            status: KeyStatus.USED,
            used_at: new Date(),
            end_at: new Date(Date.now() + keyData.exp * 24 * 60 * 60 * 1000),
            assigned_workstation: workstation._id,
        });

        return workstation;
    };

    listAllWorkstations = async () => {
        return await this.workstationRepository.findAll();
    };

    getWorkstationById = async (id: string) => {
        const workstation = await this.workstationRepository.findById(id);
        if (!workstation) {
            throw new NotFoundError("Workstation not found");
        }
        return workstation;
    };

    updateWorkstation = async (
        userId: any,
        id: string,
        workstationData: z.infer<typeof UpdateWorkstationSchema>
    ) => {
        return await this.workstationRepository.updateById(id, {
            ...workstationData,
            updatedBy: userId,
        });
    };

    deleteWorkstation = async (id: string) => {
        try {
            const result = await this.workstationRepository.deleteById(id);
            if (result.deletedCount === 0) {
                throw new NotFoundError("Workstation not found");
            }
            return result;
        } catch (error) {
            if (error instanceof NotFoundError) {
                throw error;
            }
            throw new Error("Failed to delete workstation");
        }
    };

    activateWorkstation = async (id: string) => {
        const workstation = await this.getWorkstationById(id);

        const url = `${workstation.workstation_link}/api/configsys/status`;
        // const url = "http://localhost:5097/api/configsys/status";

        try {
            const response = await axios.get(url, { timeout: 5000 });

            if (response.status === 200) {
                const updatedWorkstation =
                    await this.workstationRepository.updateById(id, {
                        status: "ACTIVE",
                    });
                return updatedWorkstation;
            }
        } catch (error) {
            if (error instanceof NotFoundError) {
                throw error;
            }
            throw new BadGatewayError("Cannot connect to workstation");
        }
    };
}
