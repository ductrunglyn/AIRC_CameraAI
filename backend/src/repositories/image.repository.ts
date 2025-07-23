import { IImage } from "../interfaces/image.interface";
import { ImageModel } from "../models/image.model";
import { BaseRepository } from "./base.repository";

export class ImageRepository extends BaseRepository<IImage> {
    constructor() {
        super(ImageModel);
    }

    deleteMany(filter: object) {
        return ImageModel.deleteMany(filter);
    }
}
