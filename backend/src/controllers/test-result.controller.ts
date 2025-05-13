import { Request, Response } from "express";
import { TestResultService } from "../services/test-result.service";
import { CreateTestResultSchema } from "../validation/test-result.validation";

export class TestResultController {
    private readonly testResultService: TestResultService;

    constructor() {
        this.testResultService = new TestResultService();
    }

    createTestResult = async (req: Request, res: Response) => {
        const data = CreateTestResultSchema.parse(req.body.results);
        const result = await this.testResultService.createTestResult(data);
        res.status(201).json({
            message: "Test result created successfully",
            data: result,
            success: true,
        });
    };
}
