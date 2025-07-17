import { Router } from "express";
import { BehaviorController } from "../controllers/behavior.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const behaviorRouter: Router = Router();
const behaviorController = new BehaviorController();

behaviorRouter.get(
  "/",
  [
    // authMiddleware,
    // accessHistoryMiddleware,
    // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
  ],
  asyncHandler(behaviorController.getAllBehaviors)
);

behaviorRouter.get(
  "/dropdown",
  [],
  asyncHandler(behaviorController.getBehaviorDropdown)
);

behaviorRouter.get(
  "/:id",
  [
    // authMiddleware,
    // accessHistoryMiddleware,
    // permissionMiddleware([Permissions.GET_DEVICE]),
  ],
  asyncHandler(behaviorController.getBehaviorById)
);

behaviorRouter.post(
  "/",
  [
    // authMiddleware,
    // accessHistoryMiddleware,
    // permissionMiddleware([Permissions.ADD_DEVICE]),
  ],
  asyncHandler(behaviorController.createBehavior)
);

behaviorRouter.put(
  "/:id",
  [
    // authMiddleware,
    // accessHistoryMiddleware,
    // permissionMiddleware([Permissions.EDIT_DEVICE]),
  ],
  asyncHandler(behaviorController.updateBehavior)
);

behaviorRouter.delete(
  "/:id",
  [
    // authMiddleware,
    // accessHistoryMiddleware,
    // permissionMiddleware([Permissions.DELETE_DEVICE]),
  ],
  asyncHandler(behaviorController.deleteBehavior)
);

behaviorRouter.get(
  "/advanced",
  [
    // authMiddleware,
    // accessHistoryMiddleware,
    // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
  ],
  asyncHandler(behaviorController.advancedQuery)
);

export default behaviorRouter;
