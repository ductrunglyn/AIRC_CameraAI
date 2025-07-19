import { Router } from "express";
import { PositionController } from "../controllers/position.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const positionRouter: Router = Router();
const positionController = new PositionController();

positionRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(positionController.getAllPositions)
);

positionRouter.get(
    "/dropdown",
    asyncHandler(positionController.getPositionDropdown)
);

positionRouter.get(
    "/advanced",
    [],
    asyncHandler(positionController.advancedQuery)
);

positionRouter.get(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(positionController.getPositionById)
);

positionRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(positionController.createPosition)
);

positionRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(positionController.updatePosition)
);

positionRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(positionController.deletePosition)
);

export default positionRouter;
