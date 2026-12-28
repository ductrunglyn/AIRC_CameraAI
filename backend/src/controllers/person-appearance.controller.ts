import { Request, Response } from "express";
import { PersonAppearanceService } from "../services/person-appearance.service";
import { idSchema } from "../validation/objectid.validation";
import NotFoundError from "../errors/not-found.error";
import { CreatePersonAppearanceSchema, UpdatePersonAppearanceSchema, StrangerSyncSchema } from '../validation/person-appearance.validation';

export class PersonAppearanceController {
    private readonly personAppearanceService: PersonAppearanceService;

    constructor() {
        this.personAppearanceService = new PersonAppearanceService();
    }

    listAllPersonAppearances = async (req: Request, res: Response) => {
        const { video_id, person_id, kind, group, day } = req.query ;
        const filterParams = { video_id, person_id, kind, group, day };
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, personAppearances } =
            await this.personAppearanceService.listAllPersonAppearances(filterParams, page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: personAppearances,
            success: true,
        });
    };

    /** Danh sách đã gom theo người: mỗi người một dòng. */
    listPersonGroups = async (req: Request, res: Response) => {
        const { video_id, person_id, kind, day } = req.query;
        const page = parseInt(req.query.page as string) || 1;
        const limit = Math.min(parseInt(req.query.limit as string) || 10, 100);

        const { total, groups, days } = await this.personAppearanceService.listPersonGroups({ video_id, person_id, kind, day }, page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: groups,
            days,
            success: true,
        });
    };

    /** Máy AI báo các nhãn người lạ đã gộp / đã chuyển sang người quen. */
    syncStrangers = async (req: Request, res: Response) => {
        const { changes } = StrangerSyncSchema.parse(req.body);
        const results = await this.personAppearanceService.syncStrangers(changes);

        res.status(200).json({
            success: true,
            data: results,
        });
    };

    getPersonAppearanceById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const personAppearance = await this.personAppearanceService.getPersonAppearanceById(id);

        res.status(200).json({
            data: personAppearance,
            success: true,
        });
    };

    createPersonAppearance = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        const personAppearanceData = CreatePersonAppearanceSchema.parse(req.body);
        const personAppearance = await this.personAppearanceService.createPersonAppearance(userId, personAppearanceData);

        res.status(200).json({
            message: "Person appearance created successfully",
            success: true,
            data: personAppearance,
        });
    };

    createManyAppearances = async (req: Request, res: Response) => {
          const userId = req.userData ? req.userData.userId : null;
          const dataArray = req.body;
          const results = await this.personAppearanceService.createManyPersonAppearances(userId, dataArray);

          res.status(200).json({
            message: "Person appearance created successfully",
            success: true,
            data: results,
        });
    };

    updatePersonAppearance = async (req: Request, res: Response) => {
        const userId = req.userData ? req.userData.userId : null;
        const { id } = idSchema.parse(req.params);
        const updateData = UpdatePersonAppearanceSchema.parse(req.body);

        const personAppearance = await this.personAppearanceService.updatePersonAppearance(userId, id, updateData);

        if (!personAppearance) {
            throw new NotFoundError(`Person appearance not found`);
        }

        res.status(200).json({
            message: "Person appearance updated successfully",
            success: true,
            data: personAppearance,
        });
    };

    deletePersonAppearance = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);
        await this.personAppearanceService.deletePersonAppearance(id);

        res.status(200).json({
            message: "Person appearance deleted successfully",
            success: true,
        });
    };

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.personAppearanceService.advancedQuery(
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