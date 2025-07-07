import { ObjectId } from "bson";
import { v4 as uuidv4 } from "uuid";
import NotFoundError from "../errors/not-found.error";
import { VideoRepository } from "../repositories/video.repository";
import { PersonModel } from "../models/person.model";
import ConflictError from "../errors/conflict.error";
import { VideoModel } from "../models/video.model";
import { CameraModel } from "../models/camera.model";
import { LocationModel } from "../models/location.model";
import { CreateVideoSchema, UpdateVideoMetadataSchema } from "../validation/video.validation";
import { z } from "zod";
import { Types } from "mongoose";
import BadRequestError from "../errors/bad-request.error";


export class VideoService {
  private readonly videoRepository: VideoRepository;

  constructor() {
      this.videoRepository = new VideoRepository();
  }

  listAllVideos = async (filterParams: any, page: number, limit: number) => {
      const filter: any = {};

      if (filterParams.video_code) {
        filter["video_code"] = filterParams.video_code;
      }

      if (filterParams.video_url) {
        filter["video_url"] = filterParams.video_url;
      }

      if (filterParams.person_ids) {
        const personIds = filterParams.person_ids.split(",").map((id: string) => new Types.ObjectId(id.trim()));
        filter["person_ids"] = { $all: personIds };
      }

      if (filterParams.start_time && filterParams.end_time) {
        filter.start_time = { $lte: filterParams.end_time };
        filter.end_time = { $gte: filterParams.start_time };
      } else if (filterParams.start_time) {
        filter.end_time = { $gte: filterParams.start_time };
      } else if (filterParams.end_time) {
        filter.start_time = { $lte: filterParams.end_time };
      }

      if (filterParams.camera_id) {
        filter["camera.camera_id"] = filterParams.camera_id;
      }

      if (filterParams.location_id) {
        filter["camera.location.location_id"] = filterParams.location_id;
      }

      const total = await this.videoRepository.count(filter);

      const videos = await this.videoRepository.findAll(filter, page, limit)

      const videosWithCameraAndLocation = videos.map(video => {
        const vid = video.toObject ? video.toObject() : video;

        const camera = vid.camera || {};
        const location = camera.location || {};

        const camera_display = camera.camera_code && camera.camera_name
        ? `${camera.camera_code} - ${camera.camera_name}`
        : "Camera does not exist or has been deleted.";

        const location_display = location.location_code && location.location_name
        ? `${location.location_code} - ${location.location_name}`
        : "Location does not exist or has been deleted.";

        const locationData = {
          ...location,
          location_id: location?._id || location?.location_id || null,
          location_display
        };
      
        const cameraData = {
          ...camera,
          camera_id: camera?._id || camera?.camera_id || null,
          camera_display,
          location: locationData
        };

        return {
          ...vid,
          camera: cameraData,
        };
      });

      return { total, videos: videosWithCameraAndLocation };
  };

  getVideoById = async (id: string) => {
      const video = await this.videoRepository.findById(id);

      return { video };
  };

  createVideo = async (userId: any, videoData: z.infer<typeof CreateVideoSchema>) => {
    const cameraId = videoData.camera?.camera_id;
    if (!cameraId) {
      throw new BadRequestError("Camera ID is required");
    }

    const camera = await CameraModel.findOne({ _id: new Types.ObjectId(cameraId) })
    .select("_id camera_code camera_name location_id updated_at");
    if (!camera) {
      throw new NotFoundError("Camera not found");
    }

    const locationId = camera.location_id;
    if (!locationId) {
      throw new BadRequestError("Location not found in camera");
    }

    const location = await LocationModel.findOne({ _id: new Types.ObjectId(locationId) });
    if (!location) {
      throw new NotFoundError("Location not found");
    }

    const locationData = {
      location_id: location?._id,
      location_code: location?.location_code,
      location_name: location?.location_name,
      location_last_updated_at: location?.updated_at,
    };

    const cameraData = {
      camera_id: camera?._id,
      camera_code: camera?.camera_code,
      camera_name: camera?.camera_name,
      camera_last_updated_at: camera?.updated_at,
      location: locationData,
    };

    const video = {
      video_code: `VID-${uuidv4().replace(/-/g, "").substring(0, 8).toUpperCase()}`,
      video_url: videoData.video_url ?? "",
      person_ids: videoData.person_ids?.map((id: string) => new Types.ObjectId(id)) ?? [],
      start_time: videoData.start_time ? new Date(videoData.start_time) : undefined,
      end_time: videoData.end_time ? new Date(videoData.end_time) : undefined,
      camera: cameraData,
    }

    return await this.videoRepository.create({
      ...video,
      created_by: userId,
    });
  };

  updateVideo = async (userId: any, id: string, videoData: any) => {
    // 1. Resolve camera
    let cameraData = videoData.camera;
    if (cameraData && cameraData.camera_id) {
      const fromDb = await CameraModel.findOne(
        { camera_id: cameraData.camera_id },
        { location: 1, updated_at: 1, camera_id: 1, _id: 0 }
      ).lean();
      if (fromDb) cameraData = { ...fromDb, ...cameraData };
    }
  
    // 1.5. Lấy video gốc để giữ các trường output đặc biệt trong person_list
    const oldVideo = await this.videoRepository.findById(id).lean(); // hoặc VideoModel.findById(id).lean();
    const oldPersonList = oldVideo?.person_ids || [];
  
    // 2. Resolve person_list
    let personListData = videoData.person_list;
    if (Array.isArray(personListData) && personListData.length > 0) {
      const newPersonList = [];
      for (const person of personListData) {
        let personFromDb = null;
        if (person.person_id) {
          personFromDb = await PersonModel.findOne(
            { person_id: person.person_id },
            { full_name: 1, position: 1, updated_at: 1, person_id: 1, _id: 0 }
          ).lean();
        } else if (person.full_name) {
          personFromDb = await PersonModel.findOne(
            { full_name: person.full_name },
            { full_name: 1, position: 1, updated_at: 1, person_id: 1, _id: 0 }
          ).lean();
        }

  
        const mergedPerson = {
          ...personFromDb,
          // ...oldPerson, // behavior, timestamps cũ sẽ vào đây nếu không có ở person mới
          ...person    // trường mới truyền lên sẽ ghi đè
        };
    
          newPersonList.push(mergedPerson);
        }
        personListData = newPersonList;
    }
    
    // 3. Chuẩn bị dữ liệu update
    const dataToUpdate = {
      ...videoData,
      // updatedBy: userId,
      camera: cameraData,
      person_list: personListData,
    };
  
    console.log("dataToUpdate", dataToUpdate);
  
    const updatedVideo = await this.videoRepository.updateById(id, dataToUpdate);
  
    if (!updatedVideo) throw new Error("Video not found");
  
    return updatedVideo;
  };

  updateVideoMetadata = async (id: string, videoData: z.infer<typeof UpdateVideoMetadataSchema>) => {
    const { person_list, ...rest } = videoData;
    const updateData: Record<string, any> = { ...rest };

    let personIds: Types.ObjectId[] = [];

    if (person_list.length === 0) {
      personIds = [];
    } else {
      const persons = await PersonModel.find({ person_code: { $in: person_list } }, { _id: 1 });
      personIds = persons.map((p) => p._id);

      if (person_list.length !== personIds.length) {
        throw new BadRequestError("Some people not found");
      }
    }
    
    updateData.person_ids = personIds;

    return await this.videoRepository.findByIdAndUpdate(id, {
      $set: updateData,
      new: true,
    });
  }

  deleteVideo = async (id: string) => {
    const camera = await this.videoRepository.findById(id);

    if (!camera) {
      throw new NotFoundError("Video not found");
    }

    return await this.videoRepository.deleteById(id);
  };
}
