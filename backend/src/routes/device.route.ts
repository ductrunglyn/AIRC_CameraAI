import { Router } from "express";
import { DeviceController } from "../controllers/device.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const deviceRouter: Router = Router();
const deviceController = new DeviceController();

deviceRouter.get(
    "/",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(deviceController.listAllDevices)
);

deviceRouter.get(
    "/:id",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(deviceController.getDeviceById)
);

deviceRouter.post(
    "/",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(deviceController.createDevice)
);

deviceRouter.post(
    "/test-connection",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.TEST_DEVICE_CONNECTION]),
    ],
    asyncHandler(deviceController.testConnection)
);

deviceRouter.post(
    "/:id/connect",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.CONNECT_DEVICE]),
    ],
    asyncHandler(deviceController.connectDevice)
);

deviceRouter.post(
    "/:id/disconnect",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.CONNECT_DEVICE]),
    ],
    asyncHandler(deviceController.disconnectDevice)
);

deviceRouter.put(
    "/:id",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(deviceController.updateDevice)
);

deviceRouter.delete(
    "/:id",
    [
        authMiddleware,
        accessHistoryMiddleware,
        permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(deviceController.deleteDevice)
);

export default deviceRouter;
