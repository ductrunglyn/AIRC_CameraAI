import { Router } from "express";
import asyncHandler from "express-async-handler";
import { keyAuthMiddleware } from "../middleware/key-auth.middleware";
import { WorkstationController } from "../controllers/workstation.controller";
import { TestResultController } from "../controllers/test-result.controller";

const consoleRouter: Router = Router();
const workstationController = new WorkstationController();
const testResultController = new TestResultController();

// Route to create a workstation
consoleRouter.post(
    "/workstations",
    keyAuthMiddleware(true), // Middleware to validate API Key (for workstation creation)
    asyncHandler(workstationController.createWorkstationFromConsole)
);

// Route to create a test result
consoleRouter.post(
    "/test-results",
    keyAuthMiddleware(false), // Middleware to validate API Key (for test results)
    asyncHandler(testResultController.createTestResult)
);

export default consoleRouter;
