import { Request, Response } from "express";
import { DeviceService } from "../services/device.service";
import {
    CreateDeviceSchema,
    DeviceTestSchema,
    UpdateDeviceSchema,
} from "../validation/device.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";
import { connect } from "mongoose";

export class DeviceController {
    private readonly deviceService: DeviceService;

    constructor() {
        this.deviceService = new DeviceService();
    }

    createDevice = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData.userId;

        const deviceData = CreateDeviceSchema.parse(req.body);
        const device = await this.deviceService.createDevice(
            userId,
            deviceData
        );

        res.status(201).json({
            message: "Device created successfully",
            success: true,
            data: device,
        });
    };

    listAllDevices = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, devices } = await this.deviceService.listAllDevices(
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: devices,
            success: true,
        });
    };

    getDeviceById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const device = await this.deviceService.getDeviceById(id);

        res.status(200).json({
            data: device,
            success: true,
        });
    };

    updateDevice = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData.userId;

        const { id } = idSchema.parse(req.params);

        const deviceData = UpdateDeviceSchema.parse(req.body);

        const device = await this.deviceService.updateDevice(
            userId,
            id,
            deviceData
        );

        if (!device) {
            throw new NotFoundError("Device not found");
        }

        res.status(200).json({
            message: "Device updated successfully",
            success: true,
            data: device,
        });
    };

    testConnection = async (req: Request, res: Response): Promise<void> => {
        const deviceData = CreateDeviceSchema.parse(req.body);
        const userId = req.userData.userId;

        const device = await this.deviceService.testConnection(
            userId,
            deviceData
        );

        res.status(201).json({
            message: "Device pending for connection test",
            success: true,
            data: device,
        });
    };

    connectDevice = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.deviceService.connectDevice(id);

        res.status(200).json({
            message: "Device connected successfully",
            success: true,
        });
    };

    disconnectDevice = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.deviceService.disconnectDevice(id);

        res.status(200).json({
            message: "Device disconnected successfully",
            success: true,
        });
    };

    deleteDevice = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.deviceService.deleteDevice(id);

        res.status(200).json({
            message: "Device deleted successfully",
            success: true,
        });
    };
}
