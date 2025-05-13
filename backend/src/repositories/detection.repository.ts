import { IDetection } from "../interfaces/detection.interface";
import { DetectionModel } from "../models/detection.model";
import { BaseRepository } from "./base.repository";

export class DetectionRepository extends BaseRepository<IDetection> {
    constructor() {
        super(DetectionModel);
    }
}