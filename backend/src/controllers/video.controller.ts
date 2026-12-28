import { Request, Response } from "express";
import { VideoService } from "../services/video.service";
import { idSchema } from "../validation/objectid.validation";
import NotFoundError from "../errors/not-found.error";
import { CreateVideoSchema, UpdateVideoMetadataSchema, UpdateVideoSchema } from "../validation/video.validation";

export class VideoController {
    private readonly videoService: VideoService;

    constructor() {
        this.videoService = new VideoService();
    }

    listAllVideos = async (req: Request, res: Response) => {
        const { video_code, video_url, person_ids, start_time, end_time, camera_id, location_id, behavior_ids, has_people } = req.query ;
        const filterParams = { video_code, video_url, person_ids, start_time, end_time, camera_id, location_id, behavior_ids, has_people };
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

    createVideo = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        const videoData = CreateVideoSchema.parse(req.body);
        const video = await this.videoService.createVideo(userId, videoData);

        res.status(200).json({
            message: "Video created successfully",
            success: true,
            data: video,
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

    updateVideoMetadata = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);
        const videoData = UpdateVideoMetadataSchema.parse(req.body);
        const video = await this.videoService.updateVideoMetadata(id, videoData);

        res.sendStatus(204);
    }
    
    deleteVideo = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.videoService.deleteVideo(id);

        res.status(200).json({
            message: "Video deleted successfully",
            success: true,
        });
    };

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.videoService.advancedQuery(
        filter,
        page,
        limit
        );
        res
        .status(200)
        .json({
            page,
            limit,
            pages: Math.ceil(total / limit),
            total,
            data: data,
            success: true,
        });
    };
}
