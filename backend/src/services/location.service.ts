import { ILocation } from "../interfaces/location.interface";
import { LocationRepository } from "../repositories/location.repository";

export class LocationService {
  private readonly locationRepository: LocationRepository;

  constructor() {
    this.locationRepository = new LocationRepository();
  }

  createLocation = async (locationData: ILocation) => {
    return this.locationRepository.create(locationData);
  };
}
