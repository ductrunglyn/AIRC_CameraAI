import { raw, Request, Response } from "express";
import { BehaviorService } from "../services/behavior.service";
import {
  CreateBehaviorSchema,
  UpdateBehaviorSchema,
} from "../validation/behavior.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";
import { mongo } from "mongoose";

export class BehaviorController {
  private readonly behaviorService: BehaviorService;

  constructor() {
    this.behaviorService = new BehaviorService();
  }

  getAllBehaviors = async (req: Request, res: Response): Promise<void> => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const filter = req.query;

    const { total, behaviors } = await this.behaviorService.getAllBehaviors(
      filter,
      page,
      limit
    );

    res.status(200).json({
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
      data: behaviors,
      success: true,
    });
  };

  getBehaviorById = async (req: Request, res: Response): Promise<void> => {
    const { id } = idSchema.parse(req.params);

    const behavior = await this.behaviorService.getBehaviorById(id);

    res.status(200).json({
      data: behavior,
      success: true,
    });
  };

  getBehaviorDropdown = async (req: Request, res: Response): Promise<void> => {
    const behaviors = await this.behaviorService.getBehaviorDropdown();

    res.status(200).json({
      data: behaviors,
      success: true,
    });
  };

  createBehavior = async (req: Request, res: Response): Promise<void> => {
    const userId = req.userData ? req.userData.userId : null;

    const behaviorData = CreateBehaviorSchema.parse(req.body);
    const behavior = await this.behaviorService.createBehavior(
      userId,
      behaviorData
    );

    res.status(201).json({
      message: "Behavior created successfully",
      success: true,
      data: behavior,
    });
  };

  updateBehavior = async (req: Request, res: Response): Promise<void> => {
    const userId = req.userData ? req.userData.userId : null;

    const { id } = idSchema.parse(req.params);

    const behaviorData = UpdateBehaviorSchema.parse(req.body);

    const behavior = await this.behaviorService.updateBehavior(
      userId,
      id,
      behaviorData
    );

    if (!behavior) {
      throw new NotFoundError("Behavior not found");
    }

    res.status(200).json({
      message: "Behavior updated successfully",
      success: true,
      data: behavior,
    });
  };

  deleteBehavior = async (req: Request, res: Response) => {
    const { id } = idSchema.parse(req.params);

    await this.behaviorService.deleteBehavior(id);

    res.status(200).json({
      message: "Behavior deleted successfully",
      success: true,
    });
  };

  advancedQuery = async (req: Request, res: Response): Promise<void> => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const filter = req.query;
    const { total, data } = await this.behaviorService.advancedQuery(
      filter,
      page,
      limit
    );
    res
      .status(200)
      .json({
        page,
        limit,
        pages: Math.ceil(total / limit),
        total,
        data: data,
        success: true,
      });
  };
}
