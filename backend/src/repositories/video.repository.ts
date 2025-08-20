import { ProjectionType } from "mongoose";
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

  public async findPaged(
    filter: object,
    projection: ProjectionType<IVideo>,
    skip: number,
    limit: number
  ): Promise<IVideo[]> {
    return this.model.find(filter, projection).skip(skip).limit(limit).exec();
  }

  public async countDoc(filter: object): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  public async aggregate(pipeline: any[]): Promise<any[]> {
    return this.model.aggregate(pipeline).exec();
  }
}
