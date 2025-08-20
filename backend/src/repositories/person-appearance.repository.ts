import { ProjectionType } from "mongoose";
import { IPersonAppearance } from "../interfaces/person-appearance.interface";
import { PersonAppearanceModel } from "../models/person-appearance.model";
import { BaseRepository } from "./base.repository";

export class PersonAppearanceRepository extends BaseRepository<IPersonAppearance> {
  constructor() {
    super(PersonAppearanceModel);
  }

  public async findPaged(
    filter: object,
    projection: ProjectionType<IPersonAppearance>,
    skip: number,
    limit: number
  ): Promise<IPersonAppearance[]> {
    return this.model.find(filter, projection).skip(skip).limit(limit).exec();
  }

  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
