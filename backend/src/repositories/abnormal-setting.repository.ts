import { IAbnormalSetting } from "../interfaces/abnormal-setting.interface";
import { AbnormalSettingModel } from "../models/abnormal-setting.model";
import { BaseRepository } from "./base.repository";

export class AbnormalSettingRepository extends BaseRepository<IAbnormalSetting> {
    constructor() {
        super(AbnormalSettingModel);
    }

    findAbnormalSettingBySeverityIdAndBehaviorId(severity_id: string, behavior_id: string) {
        return AbnormalSettingModel.findOne({ severity_id, behavior_id });
    }

    findAbnormalSettingBySeverityId(severity_id: string) {
        return AbnormalSettingModel.find({ severity_id });
    }
    
    
}
