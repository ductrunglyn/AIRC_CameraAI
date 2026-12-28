import { Express } from "express";
import { bootstrapExpress } from "./app";
import { logger } from "./config/logger";
import { validateEnv } from "./config/env.config";
import { connectToDB } from "./config/mongoose";
import { khoiPhucTachMatDoDang } from "./services/face.service";
import { StrangerReviewService } from "./services/stranger-review.service";
import { PermissionModel } from "./models/permission.model";
import { Permissions } from "./enums/permissions.enum";
import { RoleModel } from "./models/role.model";

// Ensure environment variables are validated early
validateEnv();

export const bootstrap = async (app: Express) => {
    try {
        // Connect to the database
        await connectToDB();

        // Việc tách khuôn mặt chạy nền nằm trong bộ nhớ, khởi động lại là mất.
        await khoiPhucTachMatDoDang();

        // Quyền "Gửi báo cáo qua email" (21/10/2026). Admin có toàn quyền nên tự có;
        // tạo sẵn trong CSDL để trang Phân quyền cấp được cho vai trò khác.
        await PermissionModel.updateOne(
            { name: Permissions.SEND_DAILY_REPORT },
            { $setOnInsert: { name: Permissions.SEND_DAILY_REPORT, description: "Gửi báo cáo xuất hiện qua email" } },
            { upsert: true }
        );

        // Vai trò "Người xem" (11/12/2026): chỉ đọc Tổng quan, Xem camera, Video,
        // Lượt xuất hiện. Chỉ TẠO khi chưa có ($setOnInsert) — quản trị đã chỉnh gì
        // trên trang Vai trò & quyền thì giữ nguyên, khởi động lại không ghi đè.
        const quyenXem = await PermissionModel.findOneAndUpdate(
            { name: Permissions.MONITOR_VIEW },
            { $setOnInsert: { name: Permissions.MONITOR_VIEW, description: "Xem Tổng quan, camera, video và lượt xuất hiện (chỉ đọc)" } },
            { upsert: true, new: true }
        );
        await RoleModel.updateOne(
            { name: "Người xem" },
            {
                $setOnInsert: {
                    name: "Người xem",
                    description: "Chỉ xem: Tổng quan, Xem camera, Video, Lượt xuất hiện. Không thêm, sửa, xoá gì.",
                    permissions: [quyenXem._id],
                    grantAll: false,
                    status: true,
                },
            },
            { upsert: true }
        );

        // Chấm ảnh mẫu người lạ định kỳ cho tab Người lạ (trang Huấn luyện).
        StrangerReviewService.batDauDinhKy();

        // Initialize Express app
        bootstrapExpress(app);

        // Log the completion of bootstrap
        logger.info("Express app initiated.");
    } catch (error) {
        // Log the error and terminate the application
        logger.error("Error during bootstrap:", error);
        process.exit(1); // Ensure the application does not run in an unstable state
    }
};;
