import { Request, Response } from "express";
import { DeviceTestIndexService } from "../services/device-test-index.service";
import { CreateDeviceTestIndexWithCodeSchema } from "../validation/device-test-index.validation";
import { idSchema } from "../validation/objectid.validation";

export class DeviceTestIndexController {
    private readonly deviceTestIndexService: DeviceTestIndexService;

    constructor() {
        this.deviceTestIndexService = new DeviceTestIndexService();
    }

    createDeviceTestIndex = async (req: Request, res: Response) => {
        const data = CreateDeviceTestIndexWithCodeSchema.parse(req.body);
        const userId = req.userData.userId;

        const deviceTestIndex =
            await this.deviceTestIndexService.createDeviceTestIndex(
                userId,
                data
            );

        res.status(201).json({
            message: "Device test index created successfully",
            data: deviceTestIndex,
            success: true,
        });
    };

    listAllDeviceTestIndices = async (req: Request, res: Response) => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, data } =
            await this.deviceTestIndexService.listAllDeviceTestIndices(
                page,
                limit
            );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data,
            success: true,
        });
    };

    getDeviceTestIndexById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const data = await this.deviceTestIndexService.getDeviceTestIndexById(
            id
        );

        res.status(200).json({
            data,
            success: true,
        });
    };
}
