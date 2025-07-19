import { raw, Request, Response } from "express";
import { PositionService } from "../services/position.service";
import { CreatePositionSchema, UpdatePositionSchema } from "../validation/position.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";

export class PositionController {
    private readonly positionService: PositionService;

    constructor() {
        this.positionService = new PositionService();
    }

    getAllPositions = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, positions } = await this.positionService.getAllPositions(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: positions,
            success: true,
        });
    };

    getPositionById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const position = await this.positionService.getPositionById(id);

        res.status(200).json({
            data: position,
            success: true,
        });
    };

    getPositionDropdown = async (req: Request, res: Response): Promise<void> => {
        const positions = await this.positionService.getPositionDropdown();

        res.status(200).json({
            data: positions,
            success: true,
        });
    };

    createPosition = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const positionData = CreatePositionSchema.parse(req.body);
        const position = await this.positionService.createPosition(
            userId,
            positionData
        );

        res.status(201).json({
            message: "Position created successfully",
            success: true,
            data: position,
        });
    };

    updatePosition = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        

        const { id } = idSchema.parse(req.params);
        

        const positionData = UpdatePositionSchema.parse(req.body);

        const position = await this.positionService.updatePosition(
            userId,
            id,
            positionData
        );

        if (!position) {
            throw new NotFoundError("Position not found");
        }

        res.status(200).json({
            message: "Position updated successfully",
            success: true,
            data: position,
        });
    };

    deletePosition = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.positionService.deletePosition(id);

        res.status(200).json({
            message: "Position deleted successfully",
            success: true,
        });
    };

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.positionService.advancedQuery(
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
