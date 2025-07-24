import { ObjectId } from "bson";
import { v4 as uuidv4 } from "uuid";
import NotFoundError from "../errors/not-found.error";
import { VideoRepository } from "../repositories/video.repository";
import { PersonModel } from "../models/person.model";
import { AbnormalSettingModel } from "../models/abnormal-setting.model";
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
import { IAppearance, IBehaviorInPersonAppearance } from "../interfaces/person-appearance.interface";
import { SeverityModel } from "../models/severity.model";
import { BehaviorModel } from "../models/behavior.model";
import { ISeverity } from "../interfaces/severity.interface";
import { IBehavior } from "../interfaces/behavior.interface";

const SQLParser = require("@synatic/noql");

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
      .populate("person_info.position_id", "position_code position_name");

      const enriched = personAppearances.map(pa => {
        const plain = pa.toObject?.() ?? pa;

        let position_display = "Position does not exist or has been deleted.";

        const position = plain.person_info?.position_id;
        if (
          position &&
          typeof position === 'object' &&
          'position_code' in position &&
          'position_name' in position
        ) {
          position_display = `${position.position_code} - ${position.position_name}`;
        }

        return {
          ...plain,
          person_info: {
            ...(plain.person_info || {}),
            position_id: position?._id || position,
            position_display
          }
        };
      });
      
      return { total, personAppearances: enriched };
  };

  getPersonAppearanceById = async (id: string) => {
      const personAppearance = await this.personAppearanceRepository.findById(id);

      return { personAppearance };
  };

  createPersonAppearance = async (userId: any, personAppearanceData: z.infer<typeof CreatePersonAppearanceSchema>) => {

    const { video_id, person_id, capture_image_url, appearances } = personAppearanceData;

    const rawPersonInfo = person_id ? await PersonModel.findById(person_id) : undefined;

    const person_info = rawPersonInfo ? {
      person_code: rawPersonInfo.person_code,
      full_name: rawPersonInfo.full_name,
      position_id: rawPersonInfo.position_id,
      latest_image_version: rawPersonInfo.latest_image_version,
      person_last_update_at: rawPersonInfo.updated_at,
    } : undefined;

    const video = await VideoModel.findById(video_id).lean();
    if (!video) throw new Error("Invalid video_id");

    const location_id = video.camera.location?.location_id;

    let convertedAppearances: IAppearance = {} as IAppearance;

    // Kiểm tra appearances tồn tại và có đủ thông tin bắt buộc
    if (!appearances || !appearances.start_time || !appearances.end_time) {
      throw new Error("appearances with start_time and end_time are required");
    }

    const enrichedBehaviors: IBehaviorInPersonAppearance[] = [];

    // Xử lý behaviors nếu có
    for (const behavior_id of appearances.behaviors || []) {
      if (!behavior_id) continue;

      const behavior = await BehaviorModel.findById(behavior_id).lean();
      if (!behavior) continue;

      const abnormalSetting = await AbnormalSettingModel.findOne({
        behavior_id: behavior_id,
        location_id: location_id,
      }).lean();

      let severityDetail;

      if (abnormalSetting?.severity_id) {
        severityDetail = await SeverityModel.findById(abnormalSetting.severity_id).lean();
      } else {
        severityDetail = await SeverityModel.findOne({ level: 0 }).lean();
      }

      enrichedBehaviors.push({
        behavior_id: behavior._id,
        behavior_code: behavior.behavior_code,
        behavior_name: behavior.behavior_name,
        behavior_last_update_at: behavior.updated_at,
        severity: severityDetail
          ? {
              severity_id: severityDetail._id,
              severity_code: severityDetail.severity_code,
              severity_name: severityDetail.severity_name,
              level: severityDetail.level,
              severity_last_update_at: severityDetail.updated_at,
            }
          : undefined,
      });
    }

    // Gán trực tiếp object appearance
    convertedAppearances = {
      start_time: new Date(appearances.start_time),
      end_time: new Date(appearances.end_time),
      behaviors: enrichedBehaviors,
    };

    return await this.personAppearanceRepository.create({
        video_id: new Types.ObjectId(video_id),
        person_id: new Types.ObjectId(person_id),
        capture_image_url: capture_image_url,
        person_info: person_info,
        appearances: convertedAppearances,
        created_by: userId,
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

  updatePersonAppearance = async (userId: any, id: string, personAppearanceData: z.infer<typeof UpdatePersonAppearanceSchema>) => {
    const updateData: any = {};
    
    if (personAppearanceData.person_id) {
      const rawPersonInfo = await PersonModel.findById(personAppearanceData.person_id);

      const person_info = rawPersonInfo ? {
        person_code: rawPersonInfo.person_code,
        full_name: rawPersonInfo.full_name,
        position_id: rawPersonInfo.position_id,
        latest_image_version: rawPersonInfo.latest_image_version,
        person_last_update_at: rawPersonInfo.updated_at,
      } : undefined;

      updateData.person_info = person_info;
      updateData.person_id = new Types.ObjectId(personAppearanceData.person_id);
    }

    if (personAppearanceData.capture_image_url) {
      updateData.capture_image_url = personAppearanceData.capture_image_url;
    }

    if (personAppearanceData.appearances) {
      const currentPersonAppearance = await this.personAppearanceRepository.findById(id);
      if (!currentPersonAppearance) throw new Error("Person appearance not found");

      const video = await VideoModel.findById(personAppearanceData.video_id).lean();
      if (!video) throw new Error("Invalid video_id");

      const location_id = video.camera.location?.location_id;

      // Lấy appearance hiện tại
      const currentAppearance = currentPersonAppearance.appearances as IAppearance;

      // Khởi tạo với giá trị hiện tại
      const updatedAppearance: IAppearance = {
        start_time: currentAppearance?.start_time,
        end_time: currentAppearance?.end_time,
        behaviors: currentAppearance?.behaviors || []
      };

      // Cập nhật start_time nếu có
      if (personAppearanceData.appearances.start_time !== undefined) {
        updatedAppearance.start_time = new Date(personAppearanceData.appearances.start_time);
      }

      // Cập nhật end_time nếu có
      if (personAppearanceData.appearances.end_time !== undefined) {
        updatedAppearance.end_time = new Date(personAppearanceData.appearances.end_time);
      }

      // Cập nhật behaviors nếu có
      if (personAppearanceData.appearances.behaviors !== undefined && Array.isArray(personAppearanceData.appearances.behaviors)) {
        const enrichedBehaviors: IBehaviorInPersonAppearance[] = [];

        for (const behavior_id of personAppearanceData.appearances.behaviors) {
          if (!behavior_id) continue;
      
          const behavior = await BehaviorModel.findById(behavior_id).lean();
          if (!behavior) continue;
      
          const abnormalSetting = await AbnormalSettingModel.findOne({
            behavior_id: behavior_id,
            location_id: location_id,
          }).lean();

          let severityDetail;

          if (abnormalSetting?.severity_id) {
            severityDetail = await SeverityModel.findById(abnormalSetting.severity_id).lean();
          } else {
            severityDetail = await SeverityModel.findOne({ level: 0 }).lean();
          }
      
          enrichedBehaviors.push({
            behavior_id: behavior._id,
            behavior_code: behavior.behavior_code,
            behavior_name: behavior.behavior_name,
            behavior_last_update_at: behavior.updated_at,
            severity: severityDetail
              ? {
                  severity_id: severityDetail._id,
                  severity_code: severityDetail.severity_code,
                  severity_name: severityDetail.severity_name,
                  level: severityDetail.level,
                  severity_last_update_at: severityDetail.updated_at,
                }
              : undefined,
          });
        }
        
        updatedAppearance.behaviors = enrichedBehaviors;
      }
      
      // Lưu appearance như một object
      updateData.appearances = updatedAppearance;
    }

    return await this.personAppearanceRepository.updateById(id, {
        ...updateData,
        updated_by: userId,
    });
  }

  deletePersonAppearance = async (id: string) => {
    const personAppearance = await this.personAppearanceRepository.findById(id);

      if (!personAppearance) {
        throw new NotFoundError("Person appearance not found");
      }

      return await this.personAppearanceRepository.deleteById(id);
  }

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "person_appearances") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.personAppearanceRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.personAppearanceRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.personAppearanceRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.personAppearanceRepository.aggregate([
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