import { Router } from "express";
import { CameraController } from "../controllers/camera.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const cameraRouter: Router = Router();
const cameraController = new CameraController();

cameraRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(cameraController.getAllCameras)
);

// New route for video streaming - no ID needed since there's only one stream
cameraRouter.get(
    "/stream",
    [],
    asyncHandler(cameraController.streamVideo)
);

cameraRouter.get(
    "/dropdown",
    [],
    asyncHandler(cameraController.getCameraDropdown)
);

cameraRouter.get(
    "/check-connection",
    [],
    asyncHandler(cameraController.checkConnection)
);

cameraRouter.get(
    "/advanced",
    [],
    asyncHandler(cameraController.advancedQuery)
);

cameraRouter.get(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(cameraController.getCameraById)
);

cameraRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(cameraController.createCamera)
);

cameraRouter.post(
    "/start",
    [],
    asyncHandler(cameraController.startCamera)
);

cameraRouter.post(
    "/stop",
    [],
    asyncHandler(cameraController.stopCamera)
);





// cameraRouter.post(
//     "/test-connection",
//     [
//         authMiddleware,
//         accessHistoryMiddleware,
//         permissionMiddleware([Permissions.TEST_DEVICE_CONNECTION]),
//     ],
//     asyncHandler(cameraController.testConnection)
// );

// cameraRouter.post(
//     "/:id/connect",
//     [
//         authMiddleware,
//         accessHistoryMiddleware,
//         permissionMiddleware([Permissions.CONNECT_DEVICE]),
//     ],
//     asyncHandler(cameraController.connectCamera)
// );

// cameraRouter.post(
//     "/:id/disconnect",
//     [
//         authMiddleware,
//         accessHistoryMiddleware,
//         permissionMiddleware([Permissions.CONNECT_DEVICE]),
//     ],
//     asyncHandler(cameraController.disconnectCamera)
// );

cameraRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(cameraController.updateCamera)
);

cameraRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(cameraController.deleteCamera)
);

export default cameraRouter;
