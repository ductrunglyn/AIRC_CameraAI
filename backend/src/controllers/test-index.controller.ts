import { Request, Response } from "express";
import { TestIndexService } from "../services/test-index.service";
import { idSchema } from "../validation/objectid.validation";

export class TestIndexController {
    private readonly testIndexService: TestIndexService;

    constructor() {
        this.testIndexService = new TestIndexService();
    }

    listAllTestIndices = async (req: Request, res: Response) => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, testIndices } =
            await this.testIndexService.listAllTestIndices(page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: testIndices,
            success: true,
        });
    };

    getTestIndexById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const testIndex = await this.testIndexService.getTestIndexById(id);

        res.status(200).json({
            data: testIndex,
            success: true,
        });
    };
}
