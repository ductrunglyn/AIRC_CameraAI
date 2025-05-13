import { Request, Response } from "express";
import { FrameService } from "../services/frame.service";
import { idSchema } from "../validation/objectid.validation";

export class FrameController {
    private readonly frameService: FrameService;

    constructor() {
        this.frameService = new FrameService();
    }

    listAllFrames = async (req: Request, res: Response) => {
        // const { location, camera_id, start_time, end_time, has_detections } = req.query ;
        // const filterParams = { location, camera_id, start_time, end_time, has_detections };
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, frames } =
            await this.frameService.listAllFrames({}, page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: frames,
            success: true,
        });
    };

    getFrameById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const frame = await this.frameService.getFrameById(id);

        res.status(200).json({
            data: frame,
            success: true,
        });
    };
}
