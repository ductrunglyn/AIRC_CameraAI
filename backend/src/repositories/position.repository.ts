import { IPosition } from "../interfaces/position.interface";
import { PositionModel } from "../models/position.model";
import { BaseRepository } from "./base.repository";

export class PositionRepository extends BaseRepository<IPosition> {
  constructor() {
    super(PositionModel);
  }

  findPositionByCode(position_code: string) {
    return PositionModel.findOne({ position_code });
  }

  findPositionByName(position_name: string) {
    return PositionModel.findOne({ position_name });
  }

  public async findPaged(
    filter: object,
    projection: object,
    skip: number,
    limit: number
  ): Promise<IPosition[]> {
    return this.model.find(filter, projection).skip(skip).limit(limit).exec();
  }

  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
