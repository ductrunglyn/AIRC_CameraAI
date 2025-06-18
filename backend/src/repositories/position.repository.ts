import { IPosition } from "../interfaces/position.interface";
import { PositionModel } from "../models/position.model";
import { BaseRepository } from "./base.repository";

export class PositionRepository extends BaseRepository<IPosition> {
    constructor() {
        super(PositionModel);
    }

    findPositionByCode(position_code: string) {
        return PositionModel.findOne({ position_code });
    }

    findPositionByName(position_name: string) {
        return PositionModel.findOne({ position_name });
    }
}
