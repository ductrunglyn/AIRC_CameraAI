import { Router } from "express";
import { DeviceTestIndexController } from "../controllers/device-test-index.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const deviceTestIndexRouter: Router = Router();
const deviceTestIndexController = new DeviceTestIndexController();

deviceTestIndexRouter.get(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_DEVICE_TEST_INDICES]),
    ],
    asyncHandler(deviceTestIndexController.listAllDeviceTestIndices)
);
deviceTestIndexRouter.get(
    "/:id",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.GET_DEVICE_TEST_INDEX])],
    asyncHandler(deviceTestIndexController.getDeviceTestIndexById)
);

deviceTestIndexRouter.post(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.ADD_DEVICE_TEST_INDEX])],
    asyncHandler(deviceTestIndexController.createDeviceTestIndex)
);

export default deviceTestIndexRouter;
