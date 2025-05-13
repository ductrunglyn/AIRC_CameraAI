import { Router } from "express";
import { Request, Response } from "express";

import accessHistoryMiddleware from "../middleware/access_log.middleware";
import authRouter from "./auth.route";
import permissionRouter from "./permission.route";
import roleRouter from "./role.route";
import userRouter from "./user.route";
import accessHistoryRouter from "./access-history.route";
import deviceRouter from "./device.route";
import testResultRouter from "./test-result.route";
import deviceTestIndexRouter from "./device-test-index.route";
import workstationRouter from "./workstation.route";
import sampleTypeRouter from "./sample-type.route";
import testIndexRouter from "./test-index.route";
import keyRouter from "./key.route";
import consoleRouter from "./console.route";
import testRequestRouter from "./test-request.route";
import testListRouter from "./test-list.route";
import cameraRouter from "./camera.route";
import videoRouter from "./video.route";
import detectionRouter from "./detection.route";
import personRouter from "./person.route";

const rootRouter: Router = Router();

// Root route
rootRouter.get(
    "/",
    [accessHistoryMiddleware],
    (req: Request, res: Response) => {
        res.json({
            message: "Hello World! This is the root route of the application.",
        });
    }
);

// Protected routes (require authentication)

rootRouter.use("/cameras", cameraRouter);
rootRouter.use("/permissions", permissionRouter);
rootRouter.use("/persons", personRouter);
rootRouter.use("/roles", roleRouter);
rootRouter.use("/users", userRouter);
rootRouter.use("/detections", detectionRouter);
rootRouter.use("/auth", authRouter);
rootRouter.use("/videos", videoRouter);
rootRouter.use("/access-history", accessHistoryRouter);
rootRouter.use("/devices", deviceRouter);
rootRouter.use("/device-test-indices", deviceTestIndexRouter);
rootRouter.use("/test-results", testResultRouter);
rootRouter.use("/workstations", workstationRouter);
rootRouter.use("/sample-types", sampleTypeRouter);
rootRouter.use("/test-indices", testIndexRouter);
rootRouter.use("/test-lists", testListRouter);
rootRouter.use("/keys", keyRouter);
rootRouter.use("/test-requests", testRequestRouter);

// Routes requiring key-based authentication
rootRouter.use("/console", consoleRouter);

export default rootRouter;
