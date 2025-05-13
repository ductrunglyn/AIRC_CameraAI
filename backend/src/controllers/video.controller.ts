import { Request, Response } from "express";
import { VideoService } from "../services/video.service";
import { idSchema } from "../validation/objectid.validation";
import NotFoundError from "../errors/not-found.error";
import { UpdateDeviceSchema } from "../validation/device.validation";
import { UpdateVideoSchema } from "../validation/video.validation";

export class VideoController {
    private readonly videoService: VideoService;

    constructor() {
        this.videoService = new VideoService();
    }

    listAllVideos = async (req: Request, res: Response) => {
        const { location, camera_id, start_time, end_time, has_detections, person_id, full_name } = req.query ;
        const filterParams = { location, camera_id, start_time, end_time, has_detections, person_id, full_name };
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, videos } =
            await this.videoService.listAllVideos(filterParams, page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: videos,
            success: true,
        });
    };

    getVideoById = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params)

        const video = await this.videoService.getVideoById(id);

        res.status(200).json({
            data: video,
            success: true,
        });
    };

    updateVideo = async (req: Request, res: Response): Promise<void> => {
        // Lấy userId từ request (nếu cần kiểm tra quyền người dùng)
        const userId = req.userData ? req.userData.userId : null;
    
        // Kiểm tra và lấy id từ params
        const { id } = idSchema.parse(req.params);
    
        // Kiểm tra dữ liệu đầu vào bằng schema đúng cho video
        const videoData = UpdateVideoSchema.parse(req.body);
    
        // Thực hiện cập nhật video
        const video = await this.videoService.updateVideo(
            userId,
            id,
            videoData
        );
    
        if (!video) {
            throw new NotFoundError("Video not found");
        }
    
        res.status(200).json({
            message: "Video updated successfully",
            success: true,
            data: video,
        });
    };
    
    deleteVideo = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.videoService.deleteVideo(id);

        res.status(200).json({
            message: "Video deleted successfully",
            success: true,
        });
    };

}
