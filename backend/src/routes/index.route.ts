import { Router } from "express";
import { Request, Response } from "express";

// import accessHistoryMiddleware from "../middleware/access_log.middleware";
// import authRouter from "./auth.route";
// import permissionRouter from "./permission.route";
// import roleRouter from "./role.route";
// import userRouter from "./user.route";
// import accessHistoryRouter from "./access-history.route";
// import cameraRouter from "./camera.route";
// import videoRouter from "./video.route";
// import personRouter from "./person.route";
// import locationRouter from "./location.route";
// import behaviorRouter from "./behavior.route";
// import severityRouter from "./severity.route";
// import positionRouter from "./position.route";
// import personAppearanceRouter from "./person-appearance.route";
// import abnormalSettingRouter from "./abnormal-setting.route";
// import imageRouter from "./image.route";



import accessHistoryMiddleware from "../middleware/access_log.middleware";
import authRouter from "../modules/auth/auth.route";
import permissionRouter from "../modules/permission/permission.route";
import roleRouter from "../modules/role/role.route";
import userRouter from "../modules/user/user.route";
import accessHistoryRouter from "../modules/access-history/access-history.route";
import cameraRouter from "../modules/camera/camera.route";
import videoRouter from "../modules/video/video.route";
import personRouter from "../modules/person/person.route";
import locationRouter from "../modules/location/location.route";
import behaviorRouter from "../modules/behavior/behavior.route";
import severityRouter from "../modules/severity/severity.route";
import positionRouter from "../modules/position/position.route";
import personAppearanceRouter from "../modules/person-appearance/person-appearance.route";
import abnormalSettingRouter from "../modules/abnormal-setting/abnormal-setting.route";
import imageRouter from "../modules/image/image.route";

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
rootRouter.use("/permissions", permissionRouter);
rootRouter.use("/roles", roleRouter);
rootRouter.use("/users", userRouter);
rootRouter.use("/auth", authRouter);
rootRouter.use("/access-history", accessHistoryRouter);


rootRouter.use("/cameras", cameraRouter);
rootRouter.use("/locations", locationRouter);
rootRouter.use("/behaviors", behaviorRouter);
rootRouter.use("/severities", severityRouter);
rootRouter.use("/people", personRouter);
rootRouter.use("/videos", videoRouter);
rootRouter.use("/positions", positionRouter);
rootRouter.use("/person-appearances", personAppearanceRouter);
rootRouter.use("/abnormal-settings", abnormalSettingRouter);
rootRouter.use("/images", imageRouter);

export default rootRouter;
