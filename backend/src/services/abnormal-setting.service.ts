import { z } from "zod";
import { CreateAbnormalSettingSchema, UpdateAbnormalSettingSchema } from "../validation/abnormal-setting.validation";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import BadGatewayError from "../errors/bad-gateway.error";
import BadRequestError from "../errors/bad-request.error";
import { Types } from "mongoose";
import dayjs from "dayjs";
import { AbnormalSettingRepository } from "../repositories/abnormal-setting.repository";

const SQLParser = require("@synatic/noql");

export class AbnormalSettingService {
  private readonly abnormalSettingRepository: AbnormalSettingRepository;

  constructor() {
    this.abnormalSettingRepository = new AbnormalSettingRepository();
  }

  getAllAbnormalSettings = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.location_id) {
      filter.location_id = new Types.ObjectId(filterParams.location_id);
    }

    if (filterParams.behavior_id) {
      filter.behavior_id = new Types.ObjectId(filterParams.behavior_id);
    }

    if (filterParams.severity_id) {
      filter.severity_id = new Types.ObjectId(filterParams.severity_id);
    }

    if (filterParams.description) {
      filter.description = { $regex: filterParams.description, $options: "i" };
    }

    const total = await this.abnormalSettingRepository.count(filter);
    const abnormalSettings = await this.abnormalSettingRepository.findAll(filter, page, limit)
    .populate("location_id", "location_code location_name")
    .populate("behavior_id", "behavior_code behavior_name")
    .populate("severity_id", "severity_code severity_name");
    const abnormalSettingsWithDisplay = abnormalSettings.map(item => {
        const abn = item.toObject?.() ?? item;
      
        const formatDisplay = (obj: any, codeKey: string, nameKey: string) =>
          obj?.[codeKey] && obj?.[nameKey] ? `${obj[codeKey]} - ${obj[nameKey]}` : null; // null = đã bị xoá; giao diện tự ghi chữ theo ngôn ngữ
      
        return {
          ...abn,
          location_id: abn.location_id?._id ?? abn.location_id,
          behavior_id: abn.behavior_id?._id ?? abn.behavior_id,
          severity_id: abn.severity_id?._id ?? abn.severity_id,
      
          location_display: formatDisplay(abn.location_id, "location_code", "location_name"),
          behavior_display: formatDisplay(abn.behavior_id, "behavior_code", "behavior_name"),
          severity_display: formatDisplay(abn.severity_id, "severity_code", "severity_name"),
        };
      });
      
      return { total, abnormalSettings: abnormalSettingsWithDisplay };
  };

  getAbnormalSettingById = async (id: string) => {
    const abnormalSetting = await this.abnormalSettingRepository.findById(id);
    if (!abnormalSetting) {
      throw new NotFoundError("Abnormal setting not found");
    }
    return abnormalSetting;
  };

  createAbnormalSetting = async (userId: any, abnormalSettingData: z.infer<typeof CreateAbnormalSettingSchema>) => {
    const { location_id, behavior_id, severity_id } = abnormalSettingData;

    const existingAbnormalSetting = await this.abnormalSettingRepository.findAbnormalSettingByLocationIdAndBehaviorId(location_id, behavior_id);
    if (existingAbnormalSetting) {
      throw new ConflictError("Behavior already exists in this location");
    }
    
    return await this.abnormalSettingRepository.create({
      ...abnormalSettingData,
      location_id: new Types.ObjectId(location_id),
      behavior_id: new Types.ObjectId(behavior_id),
      severity_id: new Types.ObjectId(severity_id),
      created_by: userId,
    });
  };

  updateAbnormalSetting = async (userId: any, id: string, abnormalSettingData: z.infer<typeof UpdateAbnormalSettingSchema>) => {
    if (abnormalSettingData.location_id && abnormalSettingData.behavior_id) {
      const existingAbnormalSetting = await this.abnormalSettingRepository.findAbnormalSettingByLocationIdAndBehaviorId(abnormalSettingData.location_id, abnormalSettingData.behavior_id);
      if (existingAbnormalSetting && !existingAbnormalSetting._id.equals(id)) {
        throw new ConflictError("Behavior already exists in this location");
      }
    }

    return await this.abnormalSettingRepository.updateById(id, {
      ...abnormalSettingData,
      updatedBy: userId,
    });
  };

  deleteAbnormalSetting = async (id: string) => {
    const abnormalSetting = await this.abnormalSettingRepository.findById(id);
    
    if (!abnormalSetting) {
      throw new NotFoundError("Abnormal setting not found");
    }

    return await this.abnormalSettingRepository.deleteById(id);
  };

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "abnormal_settings") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.abnormalSettingRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.abnormalSettingRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.abnormalSettingRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.abnormalSettingRepository.aggregate([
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
