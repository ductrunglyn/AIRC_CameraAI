import { Request, Response } from "express";
import { EnrollService } from "../services/enroll.service";

export class EnrollController {
  private readonly service = new EnrollService();

  status = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.service.status(), success: true });
  };

  history = async (req: Request, res: Response): Promise<void> => {
    const limit = Number(req.query.limit) || 50;
    res.status(200).json({ data: await this.service.history(limit), success: true });
  };

  audio = async (req: Request, res: Response): Promise<void> => {
    // req.params luôn là string, nhưng kiểu khai báo của Express là
    // string | string[] cho trường hợp route có tham số lặp — ép về string.
    const data = await this.service.audio(
      String(req.params.camera_code),
      req.query.connection_string ? String(req.query.connection_string) : undefined
    );
    res.status(200).json({ data, success: true });
  };

  calibrate = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.service.calibrate(), success: true });
  };

  arm = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.service.arm(req.body), success: true });
  };

  cancel = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.service.cancel(), success: true });
  };

  identity = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.service.identity(req.body), success: true });
  };

  answer = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.service.answer(!!req.body?.value), success: true });
  };

  pendingReview = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.service.pendingReview(), success: true });
  };

  clearReview = async (req: Request, res: Response): Promise<void> => {
    const data = await this.service.clearReview(String(req.params.person_id));
    res.status(200).json({ data, success: true });
  };
}
