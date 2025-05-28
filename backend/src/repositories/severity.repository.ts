import { ISeverity } from "../interfaces/severity.interface";
import { SeverityModel } from "../models/severity.model";
import { BaseRepository } from "./base.repository";

export class SeverityRepository extends BaseRepository<ISeverity> {
    constructor() {
        super(SeverityModel);
    }

    findSeverityByCode(severity_code: string) {
        return SeverityModel.findOne({ severity_code });
    }

    findSeverityByName(severity_name: string) {
        return SeverityModel.findOne({ severity_name });
    }
}
