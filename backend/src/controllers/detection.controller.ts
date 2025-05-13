import { Request, Response } from "express";
import { DetectionService } from "../services/detection.service";
import { idSchema } from "../validation/objectid.validation";

export class DetectionController {
    private readonly detectionService: DetectionService;

    constructor() {
        this.detectionService = new DetectionService();
    }

    listAllDetections = async (req: Request, res: Response) => {
        const { location, camera_id, start_time, end_time } = req.query ;
        const min_confidence = parseFloat(req.query.min_confidence as string) || 0;
        const filterParams = { location, camera_id, start_time, end_time, min_confidence };
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, detections } =
            await this.detectionService.listAllDetections(filterParams, page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: detections,
            success: true,
        });
    };

    getDetectionById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const detection = await this.detectionService.getDetectionById(id);

        res.status(200).json({
            data: detection,
            success: true,
        });
    };
}
