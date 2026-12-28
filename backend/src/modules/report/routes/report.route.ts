import { Router } from "express";
import { ReportController } from "../controllers/report.controller";
import { permissionMiddleware } from "../../../middleware/permission.middleware";
import { Permissions } from "../../../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../../../middleware/auth.middleware";
import accessHistoryMiddleware from "../../../middleware/access_log.middleware";

const reportRouter: Router = Router();
const reportController = new ReportController();

reportRouter.get(
    "/cameras",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES])
    ],
    asyncHandler(reportController.getCameras)
);

reportRouter.get(
    "/persons",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES])
    ],
    asyncHandler(reportController.getPersonCounts)
);

reportRouter.get(
    "/severities",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES])
    ],
    asyncHandler(reportController.getSeverityCounts)
);

// Báo cáo qua email. Khác ba route trên: BẮT BUỘC đăng nhập và có quyền — mỗi lần
// gọi /send là một bức mail đi từ tài khoản Gmail của hệ thống, mà API ra Internet
// qua tunnel.
const quyenGuiBaoCao = [authMiddleware, accessHistoryMiddleware, permissionMiddleware([Permissions.SEND_DAILY_REPORT])];
reportRouter.get("/daily-email", quyenGuiBaoCao, asyncHandler(reportController.dailyEmailStatus));
reportRouter.get("/daily-email/preview", quyenGuiBaoCao, asyncHandler(reportController.dailyEmailPreview));
reportRouter.post("/daily-email/send", quyenGuiBaoCao, asyncHandler(reportController.dailyEmailSend));

export default reportRouter;
