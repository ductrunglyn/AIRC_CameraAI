import { ILocation } from "../interfaces/location.interface";
import { LocationModel } from "../models/location.model";
import { BaseRepository } from "./base.repository";

export class LocationRepository extends BaseRepository<ILocation> {
  constructor() {
    super(LocationModel);
  }

  findLocationByCode(location_code: string) {
    return LocationModel.findOne({ location_code });
  }

  findLocationByName(location_name: string) {
    return LocationModel.findOne({ location_name });
  }

  public async findPaged(
    filter: object,
    projection: object,
    skip: number,
    limit: number
  ): Promise<ILocation[]> {
    return this.model.find(filter, projection).skip(skip).limit(limit).exec();
  }

  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
