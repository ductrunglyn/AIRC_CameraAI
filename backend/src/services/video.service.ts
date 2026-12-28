import { ObjectId } from "bson";
import { v4 as uuidv4 } from "uuid";
import NotFoundError from "../errors/not-found.error";
import { VideoRepository } from "../repositories/video.repository";
import { PersonModel } from "../models/person.model";
import ConflictError from "../errors/conflict.error";
import { VideoModel } from "../models/video.model";
import { CameraModel } from "../models/camera.model";
import { LocationModel } from "../models/location.model";
import { CreateVideoSchema, UpdateVideoMetadataSchema, UpdateVideoSchema } from "../validation/video.validation";
import { z } from "zod";
import { Types } from "mongoose";
import BadRequestError from "../errors/bad-request.error";
import { PersonAppearanceModel } from "../models/person-appearance.model";

const SQLParser = require("@synatic/noql");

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

      // Chỉ video CÓ NGƯỜI (người quen hoặc người lạ). Gần một nửa số video là đoạn
      // chỉ có chuyển động — 936/2055 ngày 2/10/2026 — và chúng đẩy hết video có
      // người ra khỏi trang đầu. Trang Danh sách video bật lọc này mặc định.
      if (filterParams.has_people === "true") {
        filter["person_ids.0"] = { $exists: true };
      } else if (filterParams.has_people === "false") {
        filter["person_ids.0"] = { $exists: false };
      }

      if (filterParams.camera_id) {
        filter["camera.camera_id"] = filterParams.camera_id;
      }

      if (filterParams.location_id) {
        filter["camera.location.location_id"] = filterParams.location_id;
      }

      if (filterParams.behavior_ids) {
        const behaviorIds = filterParams.behavior_ids.split(",").map((id: string) => new Types.ObjectId(id.trim()));
        const videoIds = await PersonAppearanceModel.distinct("video_id", { 
          "appearances.behaviors.behavior_id": { $all: behaviorIds }
        });

        filter["_id"] = { $in: videoIds };
      }

      const total = await this.videoRepository.count(filter);

      const videos = await this.videoRepository.findAll(filter, page, limit)

      // TÊN camera và địa điểm lấy từ bản HIỆN TẠI, không lấy bản chụp lưu kèm video.
      //
      // Mỗi video lưu sẵn một bản chụp {mã, tên} của camera và địa điểm lúc quay.
      // Hiển thị thẳng bản chụp đó thì đổi tên địa điểm (ví dụ LOC002 -> "HUB")
      // xong, danh sách video vẫn hiện tên cũ mãi mãi — lỗi người dùng báo ngày
      // 30/9/2026. Nay tra theo MÃ ĐỊNH DANH đã chụp: đổi tên thì hiện tên mới,
      // còn video vẫn thuộc đúng địa điểm nơi nó được quay (camera có chuyển chỗ
      // về sau cũng không kéo video cũ theo). Bản chụp chỉ còn là dự phòng khi bản
      // gốc đã bị xoá. Hai truy vấn gộp cho cả trang, không phải mỗi dòng một lượt.
      const plainVideos = videos.map((v: any) => (v.toObject ? v.toObject() : v));
      const idsOf = (xs: any[]) => [...new Set(xs.filter(Boolean).map(String))].filter((x) => Types.ObjectId.isValid(x));
      const [camerasNow, locationsNow] = await Promise.all([
        CameraModel.find({ _id: { $in: idsOf(plainVideos.map((v) => v.camera?.camera_id)) } })
          .select("camera_code camera_name").lean(),
        LocationModel.find({ _id: { $in: idsOf(plainVideos.map((v) => v.camera?.location?.location_id)) } })
          .select("location_code location_name").lean(),
      ]);
      const cameraById = new Map(camerasNow.map((c: any) => [String(c._id), c]));
      const locationById = new Map(locationsNow.map((l: any) => [String(l._id), l]));

      const videosWithCameraAndLocation = plainVideos.map(vid => {
        const snapCamera = vid.camera || {};
        const snapLocation = snapCamera.location || {};
        const liveCamera: any = cameraById.get(String(snapCamera.camera_id)) || {};
        const liveLocation: any = locationById.get(String(snapLocation.location_id)) || {};

        const camera = {
          ...snapCamera,
          camera_code: liveCamera.camera_code ?? snapCamera.camera_code,
          camera_name: liveCamera.camera_name ?? snapCamera.camera_name,
        };
        const location = {
          ...snapLocation,
          location_code: liveLocation.location_code ?? snapLocation.location_code,
          location_name: liveLocation.location_name ?? snapLocation.location_name,
        };

        const camera_display = camera.camera_code && camera.camera_name
        ? `${camera.camera_code} - ${camera.camera_name}`
        : "--";

        const location_display = location.location_code && location.location_name
        ? `${location.location_code} - ${location.location_name}`
        : "--";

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

  updateVideo = async (userId: any, id: string, videoData: z.infer<typeof UpdateVideoSchema>) => {
    const updateData: any = {};

    if (videoData.video_url !== undefined) {
      updateData.video_url = videoData.video_url;
    }

    if (videoData.person_ids !== undefined) { 
      updateData.person_ids = videoData.person_ids.map((id: string) => new Types.ObjectId(id));
    }

    if (videoData.start_time !== undefined) {
      updateData.start_time = new Date(videoData.start_time);
    }

    if (videoData.end_time !== undefined) {
      updateData.end_time = new Date(videoData.end_time);
    }

    if (videoData.camera?.camera_id !== undefined) {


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

      updateData.camera = {
        camera_id: camera?._id,
        camera_code: camera?.camera_code,
        camera_name: camera?.camera_name,
        camera_last_updated_at: camera?.updated_at,
        location: locationData,
      };
    }

    return await this.videoRepository.updateById(id, {
      ...updateData,
      updatedBy: userId,
    });
  }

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

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "videos") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.videoRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.videoRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.videoRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.videoRepository.aggregate([
          ...parsed.pipeline,
          { $count: "count" },
        ]);
        total = countObj?.count || 0;
      }
    } catch (exp) {
      console.error(exp);
      return { total, data };
    } finally {
      return { total, data };
    }
  };
}
