import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { BehaviorRepository } from "../repositories/behavior.repository";
import { CreateBehaviorSchema } from "../validation/behavior.validation";

const SQLParser = require("@synatic/noql");
export class BehaviorService {
  private readonly behaviorRepository: BehaviorRepository;

  constructor() {
    this.behaviorRepository = new BehaviorRepository();
  }

  getAllBehaviors = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.behavior_code) {
      filter.behavior_code = {
        $regex: filterParams.behavior_code,
        $options: "i",
      };
    }

    if (filterParams.behavior_name) {
      filter.behavior_name = {
        $regex: filterParams.behavior_name,
        $options: "i",
      };
    }

    if (filterParams.description) {
      filter.description = { $regex: filterParams.description, $options: "i" };
    }

    const total = await this.behaviorRepository.count(filter);
    const behaviors = await this.behaviorRepository.findAll(
      filter,
      page,
      limit
    );
    return { total, behaviors };
  };

  getBehaviorById = async (id: string) => {
    const behavior = await this.behaviorRepository.findById(id);
    if (!behavior) {
      throw new NotFoundError("Behavior not found");
    }
    return behavior;
  };

  getBehaviorDropdown = async () => {
    const behaviors = await this.behaviorRepository.findAll({}, 1, 1000);
    return behaviors.map((behavior) => ({
      _id: behavior._id,
      behavior_display: `${behavior.behavior_code} - ${behavior.behavior_name}`,
    }));
  };

  createBehavior = async (
    userId: any,
    behaviorData: z.infer<typeof CreateBehaviorSchema>
  ) => {
    const { behavior_code } = behaviorData;

    const existingBehaviorCode =
      await this.behaviorRepository.findBehaviorByCode(behavior_code);
    if (existingBehaviorCode) {
      throw new ConflictError("Behavior code already exists");
    }

    return await this.behaviorRepository.create({
      ...behaviorData,
      created_by: userId,
    });
  };

  updateBehavior = async (userId: any, id: string, behaviorData: any) => {
    return this.behaviorRepository.updateById(id, {
      ...behaviorData,
      updatedBy: userId,
    });
  };

  deleteBehavior = async (id: string) => {
    const behavior = await this.behaviorRepository.findById(id);
    if (!behavior) {
      throw new NotFoundError("Behavior not found");
    }
    return this.behaviorRepository.deleteById(id);
  };

  advancedQuery = async (filter: any, page: number, limit: number) => {
    // 1. Use @synatic/noql to parse SQL ➔ MQL (either a `find` filter or an aggregation pipeline)
    const ast = SQLParser.parseSQL(filter.sql);
    // 2. If ast.find: call repository.findAll(ast.find, page, limit);
    //    If ast.pipeline: call repository.aggregate(ast.pipeline, page, limit);
    // 3. Count via countDocuments(ast.find) or a $count aggregation.
    return { total: 0, behaviors: ast };
  };
}
