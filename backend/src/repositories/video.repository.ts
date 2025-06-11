import { IVideo } from "../interfaces/video.interface";
import { VideoModel } from "../models/video.model";
import { BaseRepository } from "./base.repository";

export class VideoRepository extends BaseRepository<IVideo> {
    constructor() {
        super(VideoModel);
    }

    findVideoById(video_id: string) {
        return VideoModel.findOne({ _id: video_id });
    }

    findByIdAndUpdate(video_id: string, videoData: any) {
        return VideoModel.findByIdAndUpdate(video_id, videoData, { new: true });
    }
}