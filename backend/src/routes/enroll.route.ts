import { Router } from "express";
import { EnrollController } from "../controllers/enroll.controller";
import asyncHandler from "express-async-handler";

const enrollRouter: Router = Router();
const enrollController = new EnrollController();

// Trạng thái phiên đang chạy và nhật ký các phiên đã chạy.
enrollRouter.get("/status", [], asyncHandler(enrollController.status));
enrollRouter.get("/history", [], asyncHandler(enrollController.history));

// Hồ sơ do luồng tự động tạo, còn thiếu thông tin.
enrollRouter.get("/pending-review", [], asyncHandler(enrollController.pendingReview));
enrollRouter.post("/:person_id/reviewed", [], asyncHandler(enrollController.clearReview));

// Khả năng loa/micro của từng camera, và hiệu chuẩn ngưỡng góc mặt.
enrollRouter.get("/audio/:camera_code", [], asyncHandler(enrollController.audio));
enrollRouter.get("/calibrate", [], asyncHandler(enrollController.calibrate));

// Điều khiển phiên.
enrollRouter.post("/arm", [], asyncHandler(enrollController.arm));
enrollRouter.post("/cancel", [], asyncHandler(enrollController.cancel));
enrollRouter.post("/identity", [], asyncHandler(enrollController.identity));
enrollRouter.post("/answer", [], asyncHandler(enrollController.answer));

export default enrollRouter;
