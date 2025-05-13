import { Router } from "express";
import { TestListController } from "../controllers/test-list.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const testListRouter: Router = Router();
const testListController = new TestListController();

testListRouter.get(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_TEST_LISTS]),
    ],
    asyncHandler(testListController.listAllTestIndices)
);

testListRouter.get(
    "/:id",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.GET_TEST_LIST]),
    ],
    asyncHandler(testListController.getTestListById)
);

export default testListRouter;
