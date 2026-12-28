import { NextFunction, raw, Request, Response } from "express";
import { LocationService } from "../../../services/location.service";
import { CreateLocationSchema, UpdateLocationSchema } from "../../../validation/location.validation";
import NotFoundError from "../../../errors/not-found.error";
import { idSchema } from "../../../validation/objectid.validation";
import { CameraReportService } from "../services/camera.report.service";
import { PersonReportService } from "../services/person.report.service";
import { SeverityReportService } from "../services/severity.report.service";
import { DailyReportService } from "../../../services/daily-report.service";

export class ReportController {
    private readonly cameraReportService: CameraReportService;
    private readonly personReportService: PersonReportService;
    private readonly severityReportService: SeverityReportService;
    private readonly dailyReportService = new DailyReportService();

    constructor() {
        this.cameraReportService = new CameraReportService();
        this.personReportService = new PersonReportService();
        this.severityReportService = new SeverityReportService();
    }

    // ---- Báo cáo qua email (gửi tay ngoài lần tự động 16:30) ----
    dailyEmailStatus = async (req: Request, res: Response) => {
        res.json({ success: true, data: await this.dailyReportService.getStatus() });
    };

    dailyEmailPreview = async (req: Request, res: Response) => {
        res.json({ success: true, data: await this.dailyReportService.preview(req.query.date as string | undefined, req.query.session as string | undefined) });
    };

    dailyEmailSend = async (req: Request, res: Response) => {
        const { date, session, to } = req.body ?? {};
        const by = req.userData?.detail_user?.name || req.userData?.username || "admin";
        res.json({ success: true, data: await this.dailyReportService.send({ date, session, to, by }) });
    };

    getCameras = async (req: Request, res: Response) => {
        const cameras = await this.cameraReportService.getCameras();
        res.status(200).json(cameras);
    }

    getPersonCounts = async (req: Request, res: Response, next: NextFunction) => {
        try {
          const { preset, from, to } = req.query as {
            preset?: string; from?: string; to?: string;
          };
    
          const data = await this.personReportService.getCountsByName({
            preset: preset as any,   // "today_hourly" | "month_daily" |a ...
            from, to,
          });
    
          res.json({ success: true, data });
        } catch (e) { next(e); }
      };
    getSeverityCounts = async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { preset, from, to } = req.query as {
          preset?: string; from?: string; to?: string;
        };
  
        const data = await this.severityReportService.getCountsBySeverityLevel({
          preset: preset as any,   // "today_hourly" | "month_daily" |a ...
          from, to,
        });
  
        res.json({ success: true, data });
      } catch (e) { next(e); }
    };
}