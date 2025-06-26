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
    
}
