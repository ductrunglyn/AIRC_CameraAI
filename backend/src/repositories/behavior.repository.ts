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

  /** wrap find + projection + pagination */
  public async findPaged(
    filter: object,
    projection: object,
    skip: number,
    limit: number
  ): Promise<IBehavior[]> {
    return this.model
      .find(filter, projection)
      .skip(skip)
      .limit(limit)
      .exec();
  }

  /** wrap a countDocuments call */
  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  /** wrap aggregate */
  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
