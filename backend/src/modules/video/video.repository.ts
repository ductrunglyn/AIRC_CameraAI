import { ProjectionType } from "mongoose";
import { IVideo } from "./video.interface";
import { VideoModel } from "./video.model";
import { BaseRepository } from "../../shared/base/base.repository";
import { CameraModel } from "../camera/camera.model";
import { LocationModel } from "../location/location.model";
import { PersonModel } from "../person/person.model";
import { PersonAppearanceModel } from "../person-appearance/person-appearance.model";
export class VideoRepository extends BaseRepository<IVideo> {
  constructor() {
    super(VideoModel);
  }

  findCameraById(camera_id: any) {
    return CameraModel.findById(camera_id);
  }

  findLocationById(location_id: any) {
    return LocationModel.findById(location_id);
  }

  findPersonById(person_id: any) {
    return PersonModel.findById(person_id);
  }

  findPersonIdByCodes(person_codes: string[]) {
    return PersonModel.find({ person_code: { $in: person_codes } }, { _id: 1 });
  }

  findDistinctVideoIdsByBehaviorIds(behavior_ids: string[]) {
    return PersonAppearanceModel.distinct("video_id", { "appearances.behaviors.behavior_id": { $all: behavior_ids } });
  }

  findVideoByIdAndUpdate(video_id: string, videoData: any) {
    return VideoModel.findByIdAndUpdate(video_id, videoData, { new: true });
  }

  public async findPaged(
    filter: object,
    projection: ProjectionType<IVideo>,
    skip: number,
    limit: number
  ): Promise<IVideo[]> {
    return this.model.find(filter, projection).skip(skip).limit(limit).exec();
  }

  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
