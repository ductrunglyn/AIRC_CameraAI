import { Router } from "express";
import { TestRequestController } from "../controllers/test-request.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import test from "node:test";

const testRequestRouter: Router = Router();
const testRequestController = new TestRequestController();

testRequestRouter.get(
    "/",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_TEST_REQUESTS]),
    ],
    asyncHandler(testRequestController.listAllTestRequests)
);

testRequestRouter.post(
    "/",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.ADD_TEST_REQUEST]),
    ],
    asyncHandler(testRequestController.createTestRequest)
);

export default testRequestRouter;
