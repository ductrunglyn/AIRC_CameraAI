import { Router } from "express";
import { PersonController } from "../controllers/person.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";
import uploadImage from "../middleware/image-upload.middleware";
import { ImageController } from "../controllers/image.controller";

const imageRouter: Router = Router();
const imageController = new ImageController();

imageRouter.get(
    "/",
    asyncHandler(imageController.getAllImages)
);

imageRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.CREATE_IMAGE]),
    ],
    asyncHandler(imageController.createImage)
);

imageRouter.post(
    "/:id/upload-image",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.UPLOAD_IMAGE]),
    ],
    uploadImage.array('images', 10),
    asyncHandler(imageController.uploadImage)
);

imageRouter.delete(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_IMAGE]),
    ],
    asyncHandler(imageController.deleteImageByVersion)
);

imageRouter.delete(
    "/:image_id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_IMAGE]),
    ],
    asyncHandler(imageController.deleteImage)
);

export default imageRouter;