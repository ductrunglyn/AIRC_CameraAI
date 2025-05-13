import { Router } from "express";
import { TestIndexController } from "../controllers/test-index.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const testIndexRouter: Router = Router();
const testIndexController = new TestIndexController();

testIndexRouter.get(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_TEST_INDICES]),
    ],
    asyncHandler(testIndexController.listAllTestIndices)
);

testIndexRouter.get(
    "/:id",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.GET_TEST_INDEX]),
    ],
    asyncHandler(testIndexController.getTestIndexById)
);

export default testIndexRouter;
