import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { BehaviorRepository } from "../repositories/behavior.repository";
import { CreateBehaviorSchema } from "../validation/behavior.validation";

import { BehaviorModel } from "../models/behavior.model";
const SQLParser = require("@synatic/noql");
export class BehaviorService {
  private readonly behaviorRepository: BehaviorRepository;
  private readonly behaviorModel: typeof BehaviorModel;

  constructor() {
    this.behaviorRepository = new BehaviorRepository();
    this.behaviorModel = BehaviorModel;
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
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "behaviors") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.behaviorRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.behaviorRepository.countDoc(parsed.query || {});

        // const cursor = this.behaviorRepository.model
        //   .find(parsed.query || {}, parsed.projection || {})
        //   .skip(skip)
        //   .limit(Math.min(maxLimit, limit));

        // data = await cursor.exec();
        // total = await this.behaviorRepository.model.countDocuments(
        //   parsed.query || {}
        // );

        // data = await this.behaviorRepository
        //   .findAll(parsed.query || {}, parsed.projection || {})
        //   .limit(parsed.limit || 50);
      } else if (parsed.type === "aggregate") {
        // // parsed.pipeline  -> array of aggregation stages
        // const basePipeline = Array.isArray(parsed.pipeline) ? parsed.pipeline.slice() : [];

        // // count via aggregation
        // const countPipeline = basePipeline.concat({ $count: "count" });
        // const countResult = await this.behaviorRepository.model
        //   .aggregate(countPipeline)
        //   .exec();
        // total = countResult[0]?.count ?? 0;

        // // apply pagination
        // const pagedPipeline = basePipeline.concat(
        //   { $skip: skip },
        //   { $limit: limit }
        // );

        // data = await this.behaviorRepository.model
        //   .aggregate(pagedPipeline)
        //   .exec();

        data = await this.behaviorRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.behaviorRepository.aggregate([
          ...parsed.pipeline,
          { $count: "count" },
        ]);
        total = countObj?.count || 0;
      }
    } catch (exp) {
      console.error(exp);
      return { total, sql: parsed, data };
    } finally {
      return { total, sql: parsed, data };
    }
  };
}
