import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { PositionRepository } from "../repositories/position.repository";
import { CreatePositionSchema, UpdatePositionSchema } from "../validation/position.validation";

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
    return positions.map(position => ({
      _id: position._id,
      position_display: `${position.position_code} - ${position.position_name}`
    }));
  };

  createPosition = async (userId: any, positionData: z.infer<typeof CreatePositionSchema>) => {
    const { position_code } = positionData;

    const existingPositionCode = await this.positionRepository.findPositionByCode(position_code);
    if (existingPositionCode) {
      throw new ConflictError("Position code already exists");
    }

    return await this.positionRepository.create({
      ...positionData,
      created_by: userId,
    });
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
}
