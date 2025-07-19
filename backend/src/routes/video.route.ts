import { Router } from "express";
import { VideoController } from "../controllers/video.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const videoRouter: Router = Router();
const videoController = new VideoController();

videoRouter.get(
    "/",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_SAMPLE_TYPES]),
    ],
    asyncHandler(videoController.listAllVideos)
);

videoRouter.get(
    "/advanced",
    [],
    asyncHandler(videoController.advancedQuery)
);

videoRouter.get(
    "/:id",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_SAMPLE_TYPE]),
    ],
    asyncHandler(videoController.getVideoById)
);

videoRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
    ],
    asyncHandler(videoController.createVideo)
);

videoRouter.put(
    "/:id/metadata",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
    ],
    asyncHandler(videoController.updateVideoMetadata)
);

videoRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(videoController.updateVideo)
);

videoRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(videoController.deleteVideo)
);


export default videoRouter;
