import { Router } from "express";
import asyncHandler from "express-async-handler";
import { FaceController } from "../controllers/face.controller";
import uploadVideo from "../middleware/video-upload.middleware";
import uploadImage from "../middleware/image-upload.middleware";
import { authMiddleware } from "../middleware/auth.middleware";

const faceRouter: Router = Router();
const faceController = new FaceController();

// Hiện trạng model: biết những ai, mỗi người bao nhiêu mẫu đặc trưng.
faceRouter.get("/status", [], asyncHandler(faceController.getStatus));

// Đặc trưng khuôn mặt (tâm từng người) cho app điện thoại tự so khớp. Là dữ liệu
// sinh trắc nên BẮT BUỘC đăng nhập, khác các route cũ trong tệp này.
faceRouter.get("/mobile-bank", [authMiddleware], asyncHandler(faceController.getMobileBank));

// Tab Người lạ: người lạ quen mặt -> duyệt -> "Người cũ N" hoặc nhân sự -> huấn luyện.
// Khai TRƯỚC các đường "/:person_id/..." bên dưới.
faceRouter.get("/strangers", [], asyncHandler(faceController.listStrangers));
faceRouter.post("/strangers/refresh", [], asyncHandler(faceController.refreshStrangers));
// Rà soát lịch sử bằng video (mọi lượt người lạ, mọi ngày): xem tiến độ / bắt đầu.
faceRouter.get("/strangers/audit", [], asyncHandler(faceController.auditStatus));
faceRouter.post("/strangers/audit", [], asyncHandler(faceController.startAudit));
faceRouter.post("/strangers/:label/status", [], asyncHandler(faceController.setStrangerStatus));
faceRouter.delete("/strangers/:label", [], asyncHandler(faceController.deleteStranger));
faceRouter.post("/strangers/:label/promote", [], asyncHandler(faceController.promoteStranger));

// Danh sách người kèm dữ liệu khuôn mặt để duyệt (?status=pending|approved|trained).
faceRouter.get("/enrollments", [], asyncHandler(faceController.getEnrollments));

// Duyệt / bỏ duyệt hàng loạt — chỉ đổi cờ, không train.
faceRouter.post("/approve", [], asyncHandler(faceController.setApproval));

// Train THÊM những người đã duyệt (nhanh, ~0,4 giây).
faceRouter.post("/enroll", [], asyncHandler(faceController.enroll));

// Train LẠI TOÀN BỘ từ đầu (chậm).
faceRouter.post("/retrain", [], asyncHandler(faceController.retrain));

// Nhan video quay khuon mat -> Cloudinary -> AI Server tach mat bang YOLO.
faceRouter.post("/:person_id/video", uploadVideo.single("video"), asyncHandler(faceController.ingestVideo));

// Nhan ANH tai len (admin them nguoi tu xa, nguoi do khong dung truoc camera).
// Gioi han 60 anh/lan: du cho mot bo anh khuon mat day du ma van chan upload nham
// ca thu muc anh.
faceRouter.post("/:person_id/images", uploadImage.array("images", 60), asyncHandler(faceController.ingestImages));

// Quay truc tiep tu mot camera cua he thong (dung duoc camera RTSP).
faceRouter.post("/:person_id/capture", [], asyncHandler(faceController.captureFromCamera));

// Phien quay tu camera he thong, co xem truoc truc tiep.
faceRouter.get("/record/status", [], asyncHandler(faceController.recordingStatus));
faceRouter.post("/:person_id/record/start", [], asyncHandler(faceController.startRecording));
// Mở hộp thoại -> xem trước ngay; bấm quay -> bắt đầu ghi trên camera đã mở sẵn.
faceRouter.post("/:person_id/record/preview", [], asyncHandler(faceController.previewRecording));
faceRouter.post("/:person_id/record/begin", [], asyncHandler(faceController.beginRecording));
faceRouter.post("/:person_id/record/stop", [], asyncHandler(faceController.stopRecording));

faceRouter.post("/:person_id/pending", [], asyncHandler(faceController.markPending));
faceRouter.delete("/:person_id", [], asyncHandler(faceController.forget));

export default faceRouter;
