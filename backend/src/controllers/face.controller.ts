import { Request, Response } from "express";
import { FaceService } from "../services/face.service";
import { StrangerReviewService } from "../services/stranger-review.service";

export class FaceController {
    private readonly faceService = new FaceService();
    private readonly strangerService = new StrangerReviewService();

    // ---- Tab Người lạ (duyệt người lạ thành người đã biết) ----
    listStrangers = async (_req: Request, res: Response): Promise<void> => {
        res.status(200).json({ success: true, data: await this.strangerService.list() });
    };

    refreshStrangers = async (_req: Request, res: Response): Promise<void> => {
        res.status(200).json({ success: true, data: await this.strangerService.refresh(true) });
    };

    auditStatus = async (_req: Request, res: Response): Promise<void> => {
        res.status(200).json({ success: true, data: await this.strangerService.trangThaiRaSoat() });
    };

    startAudit = async (_req: Request, res: Response): Promise<void> => {
        res.status(200).json({ success: true, data: await this.strangerService.batDauRaSoatToanBo() });
    };

    setStrangerStatus = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({
            success: true,
            data: await this.strangerService.setStatus(String(req.params.label), String(req.body?.status ?? "")),
        });
    };

    deleteStranger = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({ success: true, data: await this.strangerService.xoa(String(req.params.label)) });
    };

    promoteStranger = async (req: Request, res: Response): Promise<void> => {
        const { mode, person } = req.body ?? {};
        res.status(200).json({
            message: "Stranger promoted successfully",
            success: true,
            data: await this.strangerService.promote((req as any).userData?.userId ?? null, String(req.params.label), String(mode ?? ""), person),
        });
    };

    getMobileBank = async (req: Request, res: Response): Promise<void> => {
        res.setHeader("Cache-Control", "no-store");
        res.status(200).json({ success: true, data: await this.faceService.getMobileBank() });
    };

    getStatus = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({
            message: "Face model status fetched successfully",
            success: true,
            data: await this.faceService.getStatus(),
        });
    };

    getEnrollments = async (req: Request, res: Response): Promise<void> => {
        const status = req.query.status as string | undefined;
        res.status(200).json({
            message: "Face enrollments fetched successfully",
            success: true,
            data: await this.faceService.getEnrollments(status),
        });
    };

    setApproval = async (req: Request, res: Response): Promise<void> => {
        const { person_ids, approved } = req.body ?? {};
        res.status(200).json({
            message: "Approval updated successfully",
            success: true,
            data: await this.faceService.setApproval(person_ids, approved !== false),
        });
    };

    enroll = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({
            message: "Incremental training finished",
            success: true,
            data: await this.faceService.enrollApproved(req.body?.person_ids),
        });
    };

    retrain = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({
            message: "Full retraining finished",
            success: true,
            data: await this.faceService.retrainAll(Boolean(req.body?.drop_legacy)),
        });
    };

    forget = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({
            message: "Person removed from model",
            success: true,
            data: await this.faceService.forget(req.params.person_id as string),
        });
    };

    ingestVideo = async (req: Request, res: Response): Promise<void> => {
        const file = (req as any).file;
        if (!file) {
            res.status(422).json({ success: false, message: "Chua gui file video (field 'video')." });
            return;
        }
        res.status(200).json({
            message: "Face video received; face extraction runs in the background",
            success: true,
            data: await this.faceService.ingestVideo(req.params.person_id as string, file.path),
        });
    };

    ingestImages = async (req: Request, res: Response): Promise<void> => {
        const files = (req as any).files as Express.Multer.File[];
        if (!files?.length) {
            res.status(422).json({ success: false, message: "Chua gui anh nao (field 'images')." });
            return;
        }
        res.status(200).json({
            message: "Face images processed successfully",
            success: true,
            data: await this.faceService.ingestImages(req.params.person_id as string, files),
        });
    };

    captureFromCamera = async (req: Request, res: Response): Promise<void> => {
        const { connection_string, seconds } = req.body ?? {};
        if (!connection_string) {
            res.status(422).json({ success: false, message: "Thieu 'connection_string'." });
            return;
        }
        res.status(200).json({
            message: "Captured from camera successfully",
            success: true,
            data: await this.faceService.captureFromCamera(
                req.params.person_id as string, connection_string, Number(seconds) || 8),
        });
    };

    startRecording = async (req: Request, res: Response): Promise<void> => {
        const { connection_string } = req.body ?? {};
        if (!connection_string) {
            res.status(422).json({ success: false, message: "Thieu 'connection_string'." });
            return;
        }
        res.status(200).json({
            message: "Recording started",
            success: true,
            data: await this.faceService.startRecording(req.params.person_id as string, connection_string),
        });
    };

    previewRecording = async (req: Request, res: Response): Promise<void> => {
        const { connection_string } = req.body ?? {};
        if (!connection_string) {
            res.status(422).json({ success: false, message: "Thieu 'connection_string'." });
            return;
        }
        res.status(200).json({
            message: "Preview opened",
            success: true,
            data: await this.faceService.openPreview(req.params.person_id as string, connection_string),
        });
    };

    beginRecording = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({
            message: "Recording started",
            success: true,
            data: await this.faceService.beginRecording(req.params.person_id as string),
        });
    };

    recordingStatus = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({ message: "ok", success: true, data: await this.faceService.recordingStatus() });
    };

    stopRecording = async (req: Request, res: Response): Promise<void> => {
        const save = req.body?.save !== false;
        const giuXem = req.body?.giu_xem === true;
        res.status(200).json({
            message: "Recording stopped",
            success: true,
            data: await this.faceService.stopRecording(req.params.person_id as string, save, giuXem),
        });
    };

    markPending = async (req: Request, res: Response): Promise<void> => {
        res.status(200).json({
            message: "Marked as pending review",
            success: true,
            data: await this.faceService.markPending(req.params.person_id as string, req.body?.video_url),
        });
    };
}
