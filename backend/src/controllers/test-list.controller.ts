import { Request, Response } from "express";
import { TestListService } from "../services/test-list.service";
import { idSchema } from "../validation/objectid.validation";

export class TestListController {
    private readonly testListService: TestListService;

    constructor() {
        this.testListService = new TestListService();
    }

    listAllTestIndices = async (req: Request, res: Response) => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, testIndices } =
            await this.testListService.listAllTestIndices(page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: testIndices,
            success: true,
        });
    };

    getTestListById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const testList = await this.testListService.getTestListById(id);

        res.status(200).json({
            data: testList,
            success: true,
        });
    };
}
