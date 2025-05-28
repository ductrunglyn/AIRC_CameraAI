import { ObjectId } from "bson";
import NotFoundError from "../errors/not-found.error";
import { VideoRepository } from "../repositories/video.repository";
// import { FrameModel } from "../models/frame.model";
import { PersonModel } from "../models/person.model";
import ConflictError from "../errors/conflict.error";
import { VideoModel } from "../models/video.model";
import { CameraModel } from "../models/camera.model";


export class VideoService {
    private readonly videoRepository: VideoRepository;

    constructor() {
        this.videoRepository = new VideoRepository();
    }

    listAllVideos = async (filterParams: any, page: number, limit: number) => {
        const filter: any = {};

        if (filterParams.camera_id) {
            filter["camera.camera_id"] = filterParams.camera_id;
        }

        if (filterParams.location) {
            filter["camera.location"] = { $regex: filterParams.location, $options: "i" };
        }

        if (filterParams.start_time && filterParams.end_time) {
            filter.start_time = { $gte: filterParams.start_time };
            filter.end_time = { $lte: filterParams.end_time };
        }

        if (filterParams.person_id) {
            filter["person_list"] = {
                $elemMatch: { person_id: filterParams.person_id }
            };
        }        

        if (filterParams.full_name) {
            filter["person_list"] = {
                $elemMatch: {
                    full_name: { $regex: filterParams.full_name, $options: 'i' }
                }
            };
        }

        //...more filters

        const total = await this.videoRepository.count();

        const videos = await this.videoRepository.findAll(
            filter,
            page,
            limit
        );
    
        return { total, videos };
    };

    getVideoById = async (id: string) => {
        const video = await this.videoRepository.findById(id);

        return { video };
    };

    // updateVideo = async (userId: any, id: string, videoData: any) => {
    //     // Thêm trường updatedBy để lưu người cập nhật
    //     const dataToUpdate = {
    //       ...videoData,
    //     //   updatedBy: userId,
    //     };
      
    //     // Cập nhật video theo _id
    //     const updatedVideo = await this.videoRepository.updateById(id, dataToUpdate);
      
    //     if (!updatedVideo) throw new Error("Video not found");
      
    //     return updatedVideo;
    //   };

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
        const oldPersonList = oldVideo?.people_ids || [];
      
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
      
            // // Tìm lại person cũ trong video để lấy behavior và timestamps cũ nếu không truyền lên mới
            // const oldPerson = oldPersonList.find(p => 
            //   (p.person_id && person.person_id && p.person_id === person.person_id) ||
            //   (p.full_name && person.full_name && p.full_name === person.full_name)
            // );
      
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
    
      deleteVideo = async (id: string) => {
        const camera = await this.videoRepository.findById(id);
    
        if (!camera) {
          throw new NotFoundError("Camera not found");
        }
    
        return await this.videoRepository.deleteById(id);
      };
}
