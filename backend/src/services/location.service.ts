import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { LocationRepository } from "../repositories/location.repository";
import { CreateLocationSchema } from "../validation/location.validation";
import { LocationModel } from "../models/location.model";
import { withGeneratedCode } from "../utils/code-generator";

const SQLParser = require("@synatic/noql");

export class LocationService {
  private readonly locationRepository: LocationRepository;

  constructor() {
    this.locationRepository = new LocationRepository();
  }

  getAllLocations = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.location_code) {
      filter.location_code = { $regex: filterParams.location_code, $options: "i" };
    }

    if (filterParams.location_name) {
      filter.location_name = { $regex: filterParams.location_name, $options: "i" };
    }

    if (filterParams.description) {
      filter.description = { $regex: filterParams.description, $options: "i" };
    }
    
    const total = await this.locationRepository.count(filter);
    const locations = await this.locationRepository.findAll(filter, page, limit);
    return { total, locations };
  };

  getLocationById = async (id: string) => {
    const location = await this.locationRepository.findById(id);
    if (!location) {
      throw new NotFoundError("Location not found");
    }
    return location;
  };

  getLocationDropdown = async () => {
    const locations = await this.locationRepository.findAll({}, 1, 1000);
    // Ô chọn phải xếp theo mã cho dễ tìm (CAM001, CAM002…). findAll giờ mặc
    // định trả mới nhất trước — đúng cho trang danh sách, nhưng lộn xộn ở đây.
    return locations
      .map(location => ({
      _id: location._id,
      location_display: `${location.location_code} - ${location.location_name}`
    }))
      .sort((a, b) => a.location_display.localeCompare(b.location_display));
  };

  createLocation = async (userId: any, locationData: z.infer<typeof CreateLocationSchema>) => {
    const { location_code } = locationData;

    // Có nhập mã thì tôn trọng lựa chọn của người dùng và kiểm tra trùng như cũ.
    if (location_code) {
      const existingLocationCode = await this.locationRepository.findLocationByCode(location_code);
      if (existingLocationCode) {
        throw new ConflictError("Location code already exists");
      }
      return await this.locationRepository.create({
        ...locationData,
        created_by: userId,
      });
    }

    // Bỏ trống thì máy chủ tự sinh mã tuần tự, và tự thử lại nếu đụng chỉ số duy nhất.
    return await withGeneratedCode(LocationModel, "location_code", "LOC", (code) =>
      this.locationRepository.create({
        ...locationData,
        location_code: code,
        created_by: userId,
      })
    );
  };

  updateLocation = async (userId: any, id: string, locationData: any) => {

    return this.locationRepository.updateById(id, {
      ...locationData,
      updatedBy: userId,
    });
  };

  deleteLocation = async (id: string) => {
    const location = await this.locationRepository.findById(id);
    if (!location) {
      throw new NotFoundError("Location not found");
    }
    return this.locationRepository.deleteById(id);
  };

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "locations") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.locationRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.locationRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.locationRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.locationRepository.aggregate([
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
