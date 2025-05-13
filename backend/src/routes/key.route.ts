import { Router } from "express";
import { KeyController } from "../controllers/key.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const keyRouter: Router = Router();
const keyController = new KeyController();

// Route to list all keys
keyRouter.get(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.LIST_ALL_KEYS])],
    asyncHandler(keyController.listAllKeys)
);

// Route to create a new key
keyRouter.post(
    "/",
    [
        authMiddleware, accessHistoryMiddleware,
        permissionMiddleware([Permissions.ADD_KEY])],
    asyncHandler(keyController.createKey)
);

export default keyRouter;
