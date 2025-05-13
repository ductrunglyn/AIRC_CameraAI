import { Request, Response } from "express";
import { SampleTypeService } from "../services/sample-type.service";
import { idSchema } from "../validation/objectid.validation";

export class SampleTypeController {
    private readonly sampleTypeService: SampleTypeService;

    constructor() {
        this.sampleTypeService = new SampleTypeService();
    }

    listAllSampleTypes = async (req: Request, res: Response) => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, sampleTypes } =
            await this.sampleTypeService.listAllSampleTypes(page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: sampleTypes,
            success: true,
        });
    };

    getSampleTypeById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const sampleType = await this.sampleTypeService.getSampleTypeById(id);

        res.status(200).json({
            data: sampleType,
            success: true,
        });
    };
}
