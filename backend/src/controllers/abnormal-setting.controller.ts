import { raw, Request, Response } from "express";
import { AbnormalSettingService } from "../services/abnormal-setting.service";
import { CreateAbnormalSettingSchema, UpdateAbnormalSettingSchema } from "../validation/abnormal-setting.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";
import { CreateLocationSchema, UpdateLocationSchema } from "../validation/location.validation";
import { CreatePersonSchema, UpdatePersonSchema } from "../validation/person.validation";

export class AbnormalSettingController {
    private readonly abnormalSettingService: AbnormalSettingService;

    constructor() {
        this.abnormalSettingService = new AbnormalSettingService();
    }

    getAllAbnormalSettings = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, abnormalSettings } = await this.abnormalSettingService.getAllAbnormalSettings(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: abnormalSettings,
            success: true,
        });
    };

    getAbnormalSettingById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const abnormalSetting = await this.abnormalSettingService.getAbnormalSettingById(id);

        res.status(200).json({
            data: abnormalSetting,
            success: true,
        });
    };
    
    createAbnormalSetting = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const abnormalSettingData = CreateAbnormalSettingSchema.parse(req.body);
        const abnormalSetting = await this.abnormalSettingService.createAbnormalSetting(
            userId,
            abnormalSettingData
        );

        res.status(201).json({
            message: "Abnormal setting created successfully",
            success: true,
            data: abnormalSetting,
        });
    };

    updateAbnormalSetting = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        

        const { id } = idSchema.parse(req.params);
        

        const abnormalSettingData = UpdateAbnormalSettingSchema.parse(req.body);

        const abnormalSetting = await this.abnormalSettingService.updateAbnormalSetting(
            userId,
            id,
            abnormalSettingData
        );

        if (!abnormalSetting) {
            throw new NotFoundError("Abnormal setting not found");
        }

        res.status(200).json({
            message: "Abnormal setting updated successfully",
            success: true,
            data: abnormalSetting,
        });
    };

    deleteAbnormalSetting = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.abnormalSettingService.deleteAbnormalSetting(id);

        res.status(200).json({
            message: "Abnormal setting deleted successfully",
            success: true,
        });
    };

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.abnormalSettingService.advancedQuery(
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
