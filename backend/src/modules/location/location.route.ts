import { Router } from "express";
import { LocationController } from "./location.controller";
import { permissionMiddleware } from "../../middleware/permission.middleware";
import { Permissions } from "../../enums/permissions.enum";
import asyncHandler from "express-async-handler";   
import { authMiddleware } from "../../middleware/auth.middleware";
import accessHistoryMiddleware from "../../middleware/access_log.middleware";

const locationRouter: Router = Router();
const locationController = new LocationController();

locationRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(locationController.getAllLocations)
);

locationRouter.get(
    "/dropdown",
    asyncHandler(locationController.getLocationDropdown)
);

locationRouter.get(
    "/advanced",
    [],
    asyncHandler(locationController.advancedQuery)
);

locationRouter.get(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(locationController.getLocationById)
);

locationRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(locationController.createLocation)
);

locationRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(locationController.updateLocation)
);

locationRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(locationController.deleteLocation)
);

export default locationRouter;
