import { IWorkstation } from "../interfaces/workstation.interface";
import { WorkstationModel } from "../models/workstation.model";
import { BaseRepository } from "./base.repository";

export class WorkstationRepository extends BaseRepository<IWorkstation> {
    constructor() {
        super(WorkstationModel);
    }

    findWorkstationByName(name: string) {
        return WorkstationModel.findOne({ name });
    }

    findWorkstationByLink(workstation_link: string) {
        return WorkstationModel.findOne({ workstation_link });
    }
}
