import {
  ClientSession,
  Document,
  PopulateOptions,
  Types,
  UpdateQuery,
} from "mongoose";
import { ICamera } from "../interfaces/camera.interface";
import { CameraModel } from "../models/camera.model";
import { BaseRepository } from "./base.repository";

export class CameraRepository extends BaseRepository<ICamera> {
  constructor() {
    super(CameraModel);
  }

  findCameraByCode(camera_code: string) {
    return CameraModel.findOne({ camera_code });
  }

  findCameraByName(camera_name: string) {
    return CameraModel.findOne({ camera_name });
  }

  findCameraByIpAddress(ip_address: string) {
    return CameraModel.findOne({ ip_address });
  }

  findCameraByConnectionString(connection_string: string) {
    return CameraModel.findOne({ connection_string });
  }

  updateByCode(
    id: string,
    update: UpdateQuery<ICamera>,
    session?: ClientSession
  ) {
    return CameraModel.findByIdAndUpdate(id, update, {
      new: true,
      session,
    }).exec();
  }

  public async findPaged(
    filter: object,
    projection: object,
    skip: number,
    limit: number
  ): Promise<ICamera[]> {
    return this.model.find(filter, projection).skip(skip).limit(limit).exec();
  }

  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
