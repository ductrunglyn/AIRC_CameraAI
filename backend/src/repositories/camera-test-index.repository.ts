import { ICameraTestIndex } from "../interfaces/camera-test-index.interface";
import { CameraTestIndexModel } from "../models/camera-test-index.model";
import { BaseRepository } from "./base.repository";

export class CameraTestIndexRepository extends BaseRepository<ICameraTestIndex> {
    constructor() {
        super(CameraTestIndexModel);
    }
}
