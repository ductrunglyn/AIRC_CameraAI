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

  public async findPaged(
    filter: object,
    projection: object,
    skip: number,
    limit: number
  ): Promise<ISeverity[]> {
    return this.model.find(filter, projection).skip(skip).limit(limit).exec();
  }

  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
