import { Router } from "express";
import { Request, Response } from "express";

import accessHistoryMiddleware from "../middleware/access_log.middleware";
import authRouter from "./auth.route";
import permissionRouter from "./permission.route";
import roleRouter from "./role.route";
import userRouter from "./user.route";
import accessHistoryRouter from "./access-history.route";
import cameraRouter from "./camera.route";
import videoRouter from "./video.route";
import personRouter from "./person.route";
import locationRouter from "./location.route";
import behaviorRouter from "./behavior.route";
import severityRouter from "./severity.route";
import positionRouter from "./position.route";
import personAppearanceRouter from "./person-appearance.route";
import abnormalSettingRouter from "./abnormal-setting.route";
import imageRouter from "./image.route";
import reportRouter from "../modules/report/routes/report.route";
import faceRouter from "./face.route";
import enrollRouter from "./enroll.route";
import healthRouter from "./health.route";
import { chinhSachTruyCap } from "../middleware/chinh-sach-truy-cap.middleware";

const rootRouter: Router = Router();

// Kiểm tra sức khoẻ. KHÔNG đặt sau accessHistoryMiddleware và không bao giờ đặt
// sau xác thực: công cụ giám sát phải gọi được kể cả khi chưa đăng nhập, và mỗi
// 30 giây một lần thì không nên sinh ra một dòng lịch sử truy cập.
rootRouter.use("/health", healthRouter);

// Mọi thứ sau dòng này đi qua chính sách truy cập: mặc định CHỈ QUẢN TRỊ, ngoại
// lệ khai trong middleware/chinh-sach-truy-cap.middleware.ts (11/12/2026).
rootRouter.use(chinhSachTruyCap);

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

rootRouter.use("/face", faceRouter);
rootRouter.use("/enroll", enrollRouter);
rootRouter.use("/reports", reportRouter);

export default rootRouter;
