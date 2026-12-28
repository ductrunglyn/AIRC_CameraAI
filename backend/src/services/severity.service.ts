import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { SeverityRepository } from "../repositories/severity.repository";
import { CreateSeveritySchema } from "../validation/severity.validation";
import { SeverityModel } from "../models/severity.model";
import { withGeneratedCode } from "../utils/code-generator";

const SQLParser = require("@synatic/noql");

export class SeverityService {
  private readonly severityRepository: SeverityRepository;

  constructor() {
    this.severityRepository = new SeverityRepository();
  }

  getAllSeverities = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.severity_code) {
      filter.severity_code = { $regex: filterParams.severity_code, $options: "i" };
    }

    if (filterParams.severity_name) {
      filter.severity_name = { $regex: filterParams.severity_name, $options: "i" };
    }

    if (filterParams.level) {
      filter.level = filterParams.level;
    }

    if (filterParams.description) {
      filter.description = { $regex: filterParams.description, $options: "i" };
    }
    
    const total = await this.severityRepository.count(filter);
    const severities = await this.severityRepository.findAll(filter, page, limit);
    return { total, severities };
  };

  getSeverityById = async (id: string) => {
    const severity = await this.severityRepository.findById(id);
    if (!severity) {
        throw new NotFoundError("Severity not found");
    }
    return severity;
  };

  getSeverityDropdown = async () => {
    const severities = await this.severityRepository.findAll({}, 1, 1000);
    // Ô chọn phải xếp theo mã cho dễ tìm (CAM001, CAM002…). findAll giờ mặc
    // định trả mới nhất trước — đúng cho trang danh sách, nhưng lộn xộn ở đây.
    return severities
      .map(severity => ({
      _id: severity._id,
      severity_display: `${severity.severity_code} - ${severity.severity_name}`
    }))
      .sort((a, b) => a.severity_display.localeCompare(b.severity_display));
  };

  createSeverity = async (userId: any, severityData: z.infer<typeof CreateSeveritySchema>) => {
    const { severity_code } = severityData;

    // Có nhập mã thì tôn trọng lựa chọn của người dùng và kiểm tra trùng như cũ.
    if (severity_code) {
      const existingSeverityCode = await this.severityRepository.findSeverityByCode(severity_code);
      if (existingSeverityCode) {
        throw new ConflictError("Severity code already exists");
      }
      return await this.severityRepository.create({
        ...severityData,
        created_by: userId,
      });
    }

    // Bỏ trống thì máy chủ tự sinh mã tuần tự, và tự thử lại nếu đụng chỉ số duy nhất.
    return await withGeneratedCode(SeverityModel, "severity_code", "SEV", (code) =>
      this.severityRepository.create({
        ...severityData,
        severity_code: code,
        created_by: userId,
      })
    );
  };

  updateSeverity = async (userId: any, id: string, severityData: any) => {

    return this.severityRepository.updateById(id, {
      ...severityData,
      updatedBy: userId,
    });
  };

  deleteSeverity = async (id: string) => {
    const severity = await this.severityRepository.findById(id);
    if (!severity) {
      throw new NotFoundError("Severity not found");
    }
    return this.severityRepository.deleteById(id);
  };

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "severities") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.severityRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.severityRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.severityRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.severityRepository.aggregate([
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
