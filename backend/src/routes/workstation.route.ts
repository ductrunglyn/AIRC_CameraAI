import { Router } from "express";
import { WorkstationController } from "../controllers/workstation.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const workstationRouter: Router = Router();
const workstationController = new WorkstationController();

workstationRouter.get(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_WORKSTATIONS]),
    ],
    asyncHandler(workstationController.listAllWorkstations)
);
workstationRouter.get(
    "/:id",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.GET_WORKSTATION]),
    ],
    asyncHandler(workstationController.getWorkstationById)
);
workstationRouter.post(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.ADD_WORKSTATION]),
    ],
    asyncHandler(workstationController.createWorkstation)
);
workstationRouter.post(
    "/activate",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.ADD_WORKSTATION]),
    ],
    asyncHandler(workstationController.activateWorkstation)
);

workstationRouter.put(
    "/:id",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.EDIT_WORKSTATION]),
    ],
    asyncHandler(workstationController.updateWorkstation)
);
workstationRouter.delete(
    "/:id",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.DELETE_WORKSTATION]),
    ],
    asyncHandler(workstationController.deleteWorkstation)
);

export default workstationRouter;
