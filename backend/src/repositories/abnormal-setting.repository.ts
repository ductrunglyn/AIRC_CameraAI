import { IAbnormalSetting } from "../interfaces/abnormal-setting.interface";
import { AbnormalSettingModel } from "../models/abnormal-setting.model";
import { BaseRepository } from "./base.repository";

export class AbnormalSettingRepository extends BaseRepository<IAbnormalSetting> {
    constructor() {
        super(AbnormalSettingModel);
    }

    findAbnormalSettingByLocationIdAndBehaviorId(location_id: string, behavior_id: string) {
        return AbnormalSettingModel.findOne({ location_id, behavior_id });
    }
    
    public async findPaged(
        filter: object,
        projection: object,
        skip: number,
        limit: number
      ): Promise<IAbnormalSetting[]> {
        return this.model
          .find(filter, projection)
          .skip(skip)
          .limit(limit)
          .exec();
      }
    
      public async countDoc(filter: object): Promise<number> {
        return this.model.countDocuments(filter).exec();
      }
    
      public async aggregate(pipeline: any[]): Promise<any[]> {
        return this.model.aggregate(pipeline).exec();
      }
}
