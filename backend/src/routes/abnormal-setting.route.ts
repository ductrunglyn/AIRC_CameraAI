import { Router } from "express";
import { AbnormalSettingController } from "../controllers/abnormal-setting.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const abnormalSettingRouter: Router = Router();
const abnormalSettingController = new AbnormalSettingController();

abnormalSettingRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(abnormalSettingController.getAllAbnormalSettings)
);

abnormalSettingRouter.get(
    "/advanced",
    [],
    asyncHandler(abnormalSettingController.advancedQuery)
);

abnormalSettingRouter.get(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(abnormalSettingController.getAbnormalSettingById)
);

abnormalSettingRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(abnormalSettingController.createAbnormalSetting)
);

abnormalSettingRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(abnormalSettingController.updateAbnormalSetting)
);

abnormalSettingRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(abnormalSettingController.deleteAbnormalSetting)
);

export default abnormalSettingRouter;
