import { Router } from "express";
import { ReportController } from "../controllers/report.controller";
import { permissionMiddleware } from "../../../middleware/permission.middleware";
import { Permissions } from "../../../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../../../middleware/auth.middleware";
import accessHistoryMiddleware from "../../../middleware/access_log.middleware";

const reportRouter: Router = Router();
const reportController = new ReportController();

reportRouter.get(
    "/cameras",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES])
    ],
    asyncHandler(reportController.getCameras)
);

reportRouter.get(
    "/persons",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES])
    ],
    asyncHandler(reportController.getPersonCounts)
);

reportRouter.get(
    "/severities",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES])
    ],
    asyncHandler(reportController.getSeverityCounts)
);


export default reportRouter;
