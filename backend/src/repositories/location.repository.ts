import { ILocation } from "../interfaces/location.interface";
import { LocationModel } from "../models/location.model";
import { BaseRepository } from "./base.repository";

export class LocationRepository extends BaseRepository<ILocation> {
    constructor() {
        super(LocationModel);
    }

    findLocationByCode(location_code: string) {
        return LocationModel.findOne({ location_code });
    }

    findLocationByName(location_name: string) {
        return LocationModel.findOne({ location_name });
    }

    
}
