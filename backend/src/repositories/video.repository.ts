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
}