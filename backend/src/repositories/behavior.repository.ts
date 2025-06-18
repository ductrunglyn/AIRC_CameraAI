import { IBehavior } from "../interfaces/behavior.interface";
import { BehaviorModel } from "../models/behavior.model";
import { BaseRepository } from "./base.repository";

export class BehaviorRepository extends BaseRepository<IBehavior> {
    constructor() {
        super(BehaviorModel);
    }

    findBehaviorByCode(behavior_code: string) {
        return BehaviorModel.findOne({ behavior_code });
    }

    findBehaviorByName(behavior_name: string) {
        return BehaviorModel.findOne({ behavior_name });
    }
}
