import { Request, Response } from "express";
import { TestRequestService } from "../services/test-request.service";
import { CreateTestRequestSchema } from "../validation/test-request.validation";

export class TestRequestController {
    private readonly testRequestService: TestRequestService;

    constructor() {
        this.testRequestService = new TestRequestService();
    }

    createTestRequest = async (req: Request, res: Response) => {
        const validatedData = CreateTestRequestSchema.parse(req.body);

        const userId = req.userData.userId;

        await this.testRequestService.createTestRequest(userId, validatedData);

        res.status(201).json({
            success: true,
            message: "Test request created",
        });
    };

    listAllTestRequests = async (req: Request, res: Response) => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, testRequests } = await this.testRequestService.listAllTestRequests(page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: testRequests,
            success: true,
        });
    };

}
