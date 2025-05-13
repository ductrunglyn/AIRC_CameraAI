import { Router } from "express";
import { DetectionController } from "../controllers/detection.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const detectionRouter: Router = Router();
const detectionController = new DetectionController();

detectionRouter.get(
    "/",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_SAMPLE_TYPES]),
    ],
    asyncHandler(detectionController.listAllDetections)
);

detectionRouter.get(
    "/:id",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_SAMPLE_TYPE]),
    ],
    asyncHandler(detectionController.getDetectionById)
);

export default detectionRouter;
