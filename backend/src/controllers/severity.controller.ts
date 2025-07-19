import { raw, Request, Response } from "express";
import { SeverityService } from "../services/severity.service";
import { CreateSeveritySchema, UpdateSeveritySchema } from "../validation/severity.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";

export class SeverityController {
    private readonly severityService: SeverityService;

    constructor() {
        this.severityService = new SeverityService();
    }

    getAllSeverities = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, severities } = await this.severityService.getAllSeverities(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: severities,
            success: true,
        });
    };

    getSeverityById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const severity = await this.severityService.getSeverityById(id);

        res.status(200).json({
            data: severity,
            success: true,
        });
    };

    getSeverityDropdown = async (req: Request, res: Response): Promise<void> => {
        const severities = await this.severityService.getSeverityDropdown();

        res.status(200).json({
            data: severities,
            success: true,
        });
    };
    
    createSeverity = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const severityData = CreateSeveritySchema.parse(req.body);
        const severity = await this.severityService.createSeverity(
            userId,
            severityData
        );

        res.status(201).json({
            message: "Severity created successfully",
            success: true,
            data: severity,
        });
    };

    updateSeverity = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        

        const { id } = idSchema.parse(req.params);
        

        const severityData = UpdateSeveritySchema.parse(req.body);

        const severity = await this.severityService.updateSeverity(
            userId,
            id,
            severityData
        );

        if (!severity) {
            throw new NotFoundError("Severity not found");
        }

        res.status(200).json({
            message: "Severity updated successfully",
            success: true,
            data: severity,
        });
    };

    deleteSeverity = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.severityService.deleteSeverity(id);

        res.status(200).json({
            message: "Severity deleted successfully",
            success: true,
        });
    };

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.severityService.advancedQuery(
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
