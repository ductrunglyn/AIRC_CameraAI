import { Router } from "express";
import { BehaviorController } from "../controllers/behavior.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";
import { SeverityController } from "../controllers/severity.controller";

const severityRouter: Router = Router();
const severityController = new SeverityController();

severityRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(severityController.getAllSeverities)
);

severityRouter.get(
    "/dropdown",
    [],
    asyncHandler(severityController.getSeverityDropdown)
);

severityRouter.get(
    "/advanced",
    [],
    asyncHandler(severityController.advancedQuery)
);

severityRouter.get(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(severityController.getSeverityById)
);

severityRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(severityController.createSeverity)
);

severityRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(severityController.updateSeverity)
);

severityRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(severityController.deleteSeverity)
);

export default severityRouter;
