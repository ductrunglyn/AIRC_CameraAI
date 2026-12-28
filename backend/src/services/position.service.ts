import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { PositionRepository } from "../repositories/position.repository";
import { CreatePositionSchema, UpdatePositionSchema } from "../validation/position.validation";
import { PositionModel } from "../models/position.model";
import { withGeneratedCode } from "../utils/code-generator";

const SQLParser = require("@synatic/noql");

export class PositionService {
  private readonly positionRepository: PositionRepository;

  constructor() {
    this.positionRepository = new PositionRepository();
  }

  getAllPositions = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.position_code) {
      filter.position_code = { $regex: filterParams.position_code, $options: "i" };
    }

    if (filterParams.position_name) {
      filter.position_name = { $regex: filterParams.position_name, $options: "i" };
    }

    if (filterParams.description) {
      filter.description = { $regex: filterParams.description, $options: "i" };
    }
    
    const total = await this.positionRepository.count(filter);
    const positions = await this.positionRepository.findAll(filter, page, limit);
    return { total, positions };
  };

  getPositionById = async (id: string) => {
    const position = await this.positionRepository.findById(id);
    if (!position) {
        throw new NotFoundError("Position not found");
    }
    return position;
  };

  getPositionDropdown = async () => { 
    const positions = await this.positionRepository.findAll({}, 1, 1000);
    // Ô chọn phải xếp theo mã cho dễ tìm (CAM001, CAM002…). findAll giờ mặc
    // định trả mới nhất trước — đúng cho trang danh sách, nhưng lộn xộn ở đây.
    return positions
      .map(position => ({
      _id: position._id,
      position_display: `${position.position_code} - ${position.position_name}`
    }))
      .sort((a, b) => a.position_display.localeCompare(b.position_display));
  };

  createPosition = async (userId: any, positionData: z.infer<typeof CreatePositionSchema>) => {
    const { position_code } = positionData;

    // Có nhập mã thì tôn trọng lựa chọn của người dùng và kiểm tra trùng như cũ.
    if (position_code) {
      const existingPositionCode = await this.positionRepository.findPositionByCode(position_code);
      if (existingPositionCode) {
        throw new ConflictError("Position code already exists");
      }
      return await this.positionRepository.create({
        ...positionData,
        created_by: userId,
      });
    }

    // Bỏ trống thì máy chủ tự sinh mã tuần tự, và tự thử lại nếu đụng chỉ số duy nhất.
    return await withGeneratedCode(PositionModel, "position_code", "POS", (code) =>
      this.positionRepository.create({
        ...positionData,
        position_code: code,
        created_by: userId,
      })
    );
  };

  updatePosition = async (userId: any, id: string, positionData: z.infer<typeof UpdatePositionSchema>) => {

    return this.positionRepository.updateById(id, {
      ...positionData,
      updatedBy: userId,
    });
  };

  deletePosition = async (id: string) => {
    const position = await this.positionRepository.findById(id);
    if (!position) {
      throw new NotFoundError("Position not found");
    }
    return this.positionRepository.deleteById(id);
  };

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "positions") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.positionRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.positionRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.positionRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.positionRepository.aggregate([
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
