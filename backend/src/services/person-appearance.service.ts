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
import { PersonAppearanceRepository } from "../repositories/person-appearance.repository";
import { CreatePersonAppearanceSchema, UpdatePersonAppearanceSchema } from "../validation/person-appearance.validation";
import { IAppearance } from "../interfaces/person-appearance.interface";

export class PersonAppearanceService {
  private readonly personAppearanceRepository: PersonAppearanceRepository;

  constructor() {
      this.personAppearanceRepository = new PersonAppearanceRepository();
  }

  listAllPersonAppearances = async (filterParams: any, page: number, limit: number) => {
      const filter: any = {};

      if (filterParams.video_id) {
          filter["video_id"] = filterParams.video_id;
      }

      if (filterParams.person_id) {
          filter["person_id"] = filterParams.person_id;
      }

      const total = await this.personAppearanceRepository.count(filter);

      const personAppearances = await this.personAppearanceRepository.findAll(filter, page, limit)


      return { total, personAppearances };
  };

  getPersonAppearanceById = async (id: string) => {
      const personAppearance = await this.personAppearanceRepository.findById(id);

      return { personAppearance };
  };

  createPersonAppearance = async (userId: any, personAppearanceData: z.infer<typeof CreatePersonAppearanceSchema>) => {

    const { video_id, person_id, capture_image_ids, person_info, appearances } = personAppearanceData;

    const convertedAppearances: IAppearance[] = (appearances || [])
    .filter(item => item.start_time && item.end_time)
    .map(item => ({
        start_time: new Date(item.start_time!),
        end_time: new Date(item.end_time!),
        behaviors: item.behaviors || [],
    }));

    // const convertedAppearances: IAppearance[] = (appearances || [])
    // .filter(item => item.start_time && item.end_time)
    // .map(item => ({
    //     start_time: new Date(item.start_time!), // dùng ! vì đã filter
    //     end_time: new Date(item.end_time!),
    //     behaviors: (item.behaviors || []).map(behavior => ({
    //     behavior_id: behavior.behavior_id ? new Types.ObjectId(behavior.behavior_id) : undefined,
    //     behavior_code: behavior.behavior_code,
    //     behavior_name: behavior.behavior_name,
    //     is_abnormal: behavior.is_abnormal,
    //     behavior_last_update_at: behavior.behavior_last_updated_at ? new Date(behavior.behavior_last_updated_at) : undefined,
    //     severity: behavior.severity
    //         ? {
    //             severity_id: behavior.severity.severity_id ? new Types.ObjectId(behavior.severity.severity_id) : undefined,
    //             severity_code: behavior.severity.severity_code,
    //             severity_name: behavior.severity.severity_name,
    //             level: behavior.severity.level,
    //             severity_last_update_at: behavior.severity.severity_last_updated_at
    //             ? new Date(behavior.severity.severity_last_updated_at)
    //             : undefined,
    //         }
    //         : undefined,
    //     })),
    // }));


    return await this.personAppearanceRepository.create({
        video_id: new Types.ObjectId(video_id),
        person_id: new Types.ObjectId(person_id),
        capture_image_ids: capture_image_ids?.map((id: string) => new Types.ObjectId(id)),
        person_info: person_info,
        appearances: convertedAppearances,
        created_by: new Types.ObjectId(userId),
    });
    };

    createManyPersonAppearances = async (userId: any, dataArray: any) => {
        const results = [];
    
        for (const data of dataArray) {
          try {
            const result = await this.createPersonAppearance(userId, data);
            results.push(result);
          } catch (error) {
            console.error('❌ Error saving appearance for:', data.person_info?.full_name, error);
          }
        }
    
        return results;
      }

  updatePersonAppearance = async (userId: any, id: string, updateData: z.infer<typeof UpdatePersonAppearanceSchema>) => {

      return await this.personAppearanceRepository.updateById(id, {
          ...updateData,
          updated_by: userId,
      });;
  }

    
}