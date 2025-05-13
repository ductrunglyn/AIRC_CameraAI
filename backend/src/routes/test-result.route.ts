import { Router } from "express";
import { TestResultController } from "../controllers/test-result.controller";
import asyncHandler from "express-async-handler";

const testResultRouter: Router = Router();
const testResultController = new TestResultController();

// testResultRouter.post("/", asyncHandler(testResultController.createTestResult));

export default testResultRouter;