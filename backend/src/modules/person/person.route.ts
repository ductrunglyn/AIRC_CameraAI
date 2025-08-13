import { Router } from "express";
import { PersonController } from "./person.controller";
import { permissionMiddleware } from "../../middleware/permission.middleware";
import { Permissions } from "../../enums/permissions.enum";    
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../../middleware/auth.middleware";
import accessHistoryMiddleware from "../../middleware/access_log.middleware";

const personRouter: Router = Router();
const personController = new PersonController();

personRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(personController.getAllPersons)
);

personRouter.get(
    "/dropdown",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(personController.getPersonDropdown)
);

personRouter.get(
    "/advanced",
    [],
    asyncHandler(personController.advancedQuery)
);

personRouter.get(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(personController.getPersonById)
);

personRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(personController.createPerson)
);

personRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(personController.updatePerson)
);

personRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(personController.deletePerson)
);

export default personRouter;
