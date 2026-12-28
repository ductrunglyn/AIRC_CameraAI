import { Router } from "express";
import { PersonAppearanceController } from "../controllers/person-appearance.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const personAppearanceRouter: Router = Router();
const personAppearanceController = new PersonAppearanceController();

personAppearanceRouter.get(
    "/",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_SAMPLE_TYPES]),
    ],
    asyncHandler(personAppearanceController.listAllPersonAppearances)
);

personAppearanceRouter.get(
    "/advanced",
    [],
    asyncHandler(personAppearanceController.advancedQuery)
);

// Phải khai TRƯỚC "/:id", không thì "groups" bị hiểu là một _id.
personAppearanceRouter.get(
    "/groups",
    [],
    asyncHandler(personAppearanceController.listPersonGroups)
);

personAppearanceRouter.post(
    "/strangers/sync",
    [],
    asyncHandler(personAppearanceController.syncStrangers)
);

personAppearanceRouter.get(
    "/:id",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_SAMPLE_TYPE]),
    ],
    asyncHandler(personAppearanceController.getPersonAppearanceById)
);

personAppearanceRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
    ],
    asyncHandler(personAppearanceController.createPersonAppearance)
);

personAppearanceRouter.post(
    "/many",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
    ],
    asyncHandler(personAppearanceController.createManyAppearances)
);

personAppearanceRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_SAMPLE_TYPE]),
    ],
    asyncHandler(personAppearanceController.updatePersonAppearance)
);

personAppearanceRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_SAMPLE_TYPE]),
    ],
    asyncHandler(personAppearanceController.deletePersonAppearance)
);

export default personAppearanceRouter;