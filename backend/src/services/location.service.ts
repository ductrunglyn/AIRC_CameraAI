import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { LocationRepository } from "../repositories/location.repository";
import { CreateLocationSchema } from "../validation/location.validation";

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
    return locations.map(location => ({
      _id: location._id,
      location_display: `${location.location_code} - ${location.location_name}`
    }));
  };

  createLocation = async (userId: any, locationData: z.infer<typeof CreateLocationSchema>) => {
    const { location_code } = locationData;

    const existingLocationCode = await this.locationRepository.findLocationByCode(location_code);
    if (existingLocationCode) {
      throw new ConflictError("Location code already exists");
    }

    return await this.locationRepository.create({
      ...locationData,
      created_by: userId,
    });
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
}
