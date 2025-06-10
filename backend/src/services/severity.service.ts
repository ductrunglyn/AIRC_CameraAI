import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { SeverityRepository } from "../repositories/severity.repository";
import { CreateSeveritySchema } from "../validation/severity.validation";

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
    return severities.map(severity => ({
      _id: severity._id,
      severity_display: `${severity.severity_code} - ${severity.severity_name}`
    }));
  };

  createSeverity = async (userId: any, severityData: z.infer<typeof CreateSeveritySchema>) => {
    const { severity_code } = severityData;

    const existingSeverityCode = await this.severityRepository.findSeverityByCode(severity_code);
    if (existingSeverityCode) {
      throw new ConflictError("Severity code already exists");
    }

    return await this.severityRepository.create({
      ...severityData,
      created_by: userId,
    });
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
}
