import { ProjectionType } from "mongoose";
import { IPersonAppearance } from "./person-appearance.interface";
import { PersonAppearanceModel } from "./person-appearance.model";
import { AbnormalSettingModel } from "../abnormal-setting/abnormal-setting.model";
import { VideoModel } from "../video/video.model";
import { PersonModel } from "../person/person.model";
import { SeverityModel } from "../severity/severity.model";
import { BehaviorModel } from "../behavior/behavior.model";
import { BaseRepository } from "../../shared/base/base.repository";
export class PersonAppearanceRepository extends BaseRepository<IPersonAppearance> {
  constructor() {
    super(PersonAppearanceModel);
  }

  findOneAbnormalSetting(behavior_id: any, location_id: any) {
    return AbnormalSettingModel.findOne({ behavior_id: behavior_id, location_id: location_id });
  }

  findPersonById(person_id: any) {
    return PersonModel.findById(person_id);
  }

  findVideoById(video_id: any) {
    return VideoModel.findById(video_id);
  }

  findSeverityById(severity_id: any) {
    return SeverityModel.findById(severity_id);
  }

  findOneSeverityByLevel(level: number) {
    return SeverityModel.findOne({ level: level });
  }

  findBehaviorById(behavior_id: any) {
    return BehaviorModel.findById(behavior_id);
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
