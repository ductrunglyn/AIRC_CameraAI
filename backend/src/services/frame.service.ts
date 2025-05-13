import { ObjectId } from "bson";
import NotFoundError from "../errors/not-found.error";
import { FrameRepository } from "../repositories/frame.repository";


export class FrameService {
    private readonly frameRepository: FrameRepository;

    constructor() {
        this.frameRepository = new FrameRepository();
    }

    listAllFrames = async (filterParams: any, page: number, limit: number) => {
        const filter: any = {};

        // if (filterParams.camera_id) {
        //     filter["camera.camera_id"] = new ObjectId(filterParams.camera_id);
        // }

        // if (filterParams.location) {
        //     filter["camera.location"] = { $regex: filterParams.location, $options: "i" };
        // }

        // if (filterParams.start_time && filterParams.end_time) {
        //     filter.start_time = { $gte: filterParams.start_time };
        //     filter.end_time = { $lte: filterParams.end_time };
        // }

        // if (filterParams.has_detections === "true") {
        //     filter.detections = { $exists: true, $ne: [] };
        // } else if (filterParams.has_detections === "false") {
        //     filter.detections = { $exists: true, $eq: [] };
        // }

        const total = await this.frameRepository.count();

        const frames = await this.frameRepository.findAll(
            filter,
            page,
            limit
        );

        return { total, frames };
    };

    getFrameById = async (id: string) => {
        const frame = await this.frameRepository.findById(id);
        if (!frame) {
            throw new NotFoundError("Sample type not found");
        }
        return frame;
    };
}
