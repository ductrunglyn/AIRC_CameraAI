import { Router } from "express";
import { SampleTypeController } from "../controllers/sample-type.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const sampleTypeRouter: Router = Router();
const sampleTypeController = new SampleTypeController();

sampleTypeRouter.get(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_SAMPLE_TYPES]),
    ],
    asyncHandler(sampleTypeController.listAllSampleTypes)
);

sampleTypeRouter.get(
    "/:id",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.GET_SAMPLE_TYPE]),
    ],
    asyncHandler(sampleTypeController.getSampleTypeById)
);

export default sampleTypeRouter;
