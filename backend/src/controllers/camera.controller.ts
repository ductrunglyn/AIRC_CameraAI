import { Request, Response } from "express";
import { CameraService } from "../services/camera.service";
import {
    CreateCameraSchema,
    CameraTestSchema,
    UpdateCameraSchema,
} from "../validation/camera.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";
import { connect } from "mongoose";

export class CameraController {
    private readonly cameraService: CameraService;

    constructor() {
        this.cameraService = new CameraService();
    }

    createCamera = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const cameraData = CreateCameraSchema.parse(req.body);
        const camera = await this.cameraService.createCamera(
            userId,
            cameraData
        );

        res.status(201).json({
            message: "Camera created successfully",
            success: true,
            data: camera,
        });
    };

    listAllCameras = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, cameras } = await this.cameraService.listAllCameras(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: cameras,
            success: true,
        });
    };

    getCameraById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const camera = await this.cameraService.getCameraById(id);

        res.status(200).json({
            data: camera,
            success: true,
        });
    };

    updateCamera = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        

        const { id } = idSchema.parse(req.params);
        

        const cameraData = UpdateCameraSchema.parse(req.body);

        const camera = await this.cameraService.updateCamera(
            userId,
            id,
            cameraData
        );

        if (!camera) {
            throw new NotFoundError("Camera not found");
        }

        res.status(200).json({
            message: "Camera updated successfully",
            success: true,
            data: camera,
        });
    };


    deleteCamera = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.cameraService.deleteCamera(id);

        res.status(200).json({
            message: "Camera deleted successfully",
            success: true,
        });
    };
    // testConnection = async (req: Request, res: Response): Promise<void> => {
    //     const cameraData = CreateCameraSchema.parse(req.body);
    //     const userId = req.userData.userId;

    //     const camera = await this.cameraService.testConnection(
    //         userId,
    //         cameraData
    //     );

    //     res.status(201).json({
    //         message: "Camera pending for connection test",
    //         success: true,
    //         data: camera,
    //     });
    // };

    // connectCamera = async (req: Request, res: Response) => {
    //     const { id } = idSchema.parse(req.params);

    //     await this.cameraService.connectCamera(id);

    //     res.status(200).json({
    //         message: "Camera connected successfully",
    //         success: true,
    //     });
    // };

    // disconnectCamera = async (req: Request, res: Response) => {
    //     const { id } = idSchema.parse(req.params);

    //     await this.cameraService.disconnectCamera(id);

    //     res.status(200).json({
    //         message: "Camera disconnected successfully",
    //         success: true,
    //     });
    // };

    
}
