import { Request, Response } from "express";
import { ImageService } from "../services/image.service";
import { CreateImageSchema } from "../validation/image.validation";

function toSingleString(value: string | string[] | undefined, fieldName: string): string {
    if (Array.isArray(value)) return value[0];
    if (typeof value === "string") return value;
    throw new Error(`Missing or invalid ${fieldName}`);
}

export class ImageController {
    private readonly imageService: ImageService;

    constructor() {
        this.imageService = new ImageService();
    }

    getAllImages = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, images } = await this.imageService.listAllImages(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: images,
            success: true,
        });
    };

    createImage = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const imageData = CreateImageSchema.parse(req.body);
        const image = await this.imageService.createImage(
            userId,
            imageData
        );

        res.status(201).json({
            message: "Image created successfully",
            success: true,
            data: image,
        });
    };

    uploadImage = async (req: Request, res: Response): Promise<void> => {
        const personId = toSingleString(req.params.id, "id");
        const version = parseInt(req.body.version) || 0;
        const files = req.files as Express.Multer.File[];

        if (!files || files.length === 0) {
            res.status(400).json({ message: "Không có ảnh nào được tải lên." });
            return;
        }

        try {
            const result = await this.imageService.uploadImage(personId, version, files);

            res.status(200).json({
                message: `Upload thành công vào version ${result.version}`,
                version: result.version,
                files: result.uploaded,
            });
        } catch (error: any) {
            console.error(error);
            const statusCode = error.status || 500;
            res.status(statusCode).json({
                message: error.message || "Lỗi không xác định khi upload ảnh",
            });
        }
    };

    deleteImage = async (req: Request, res: Response): Promise<void> => {
        const image_id = toSingleString(req.params.image_id, "image_id");

        const result = await this.imageService.deleteImage(image_id);

        res.status(200).json({
            message: `Xoá ảnh thành công`,
            success: true,
            data: result,
        });
    };

    deleteImageByVersion = async (req: Request, res: Response): Promise<void> => {
        const personId = toSingleString(req.query.person_id as any, "person_id");
        const version = parseInt(req.query.version as string) || 0;

        const result = await this.imageService.deleteImageByVersion(personId, version);

        res.status(200).json({
            message: `Xoá ảnh trong version ${version} thành công`,
            success: true,
            data: result,
        });
    };
}