import { ObjectId } from "bson";
import NotFoundError from "../errors/not-found.error";
import { DetectionRepository } from "../repositories/detection.repository";


export class DetectionService {
    private readonly detectionRepository: DetectionRepository;

    constructor() {
        this.detectionRepository = new DetectionRepository();
    }

    listAllDetections = async (filterParams: any, page: number, limit: number) => {
        const filter: any = {};
    
        // if (filterParams.camera_id) {
        //     try {
        //         filter["camera.camera_id"] = new ObjectId(filterParams.camera_id);
        //     } catch (error) {
        //         throw new Error("Invalid camera_id format");
        //     }
        // }
        filter["camera.camera_id"] = filterParams.camera_id
    
        if (filterParams.location) {
            filter["camera.location"] = filterParams.location;
        }
    
        if (filterParams.start_time && filterParams.end_time) {
            filter.detection_time = {
                $gte: new Date(filterParams.start_time),
                $lte: new Date(filterParams.end_time),
            };
        }
    
        if (filterParams.min_confidence) {
            filter.confidence = { $gte: filterParams.min_confidence };
        }

        filter.id_video = filterParams.id_video;
        // console.log(filterParams);
    
        // Count filtered results instead of all documents
        // const total = await this.detectionRepository.count(filter);
        const total = 0;

        // Fetch detections with pagination and population
        const detections = await this.detectionRepository.findAll(
            filter,
            page,
            limit,
            { path: "video", select: "_id start_time end_time url" } // Correct population syntax
        );
    
        return { total, detections };
    };

    getDetectionById = async (id: string) => {
        const detection = await this.detectionRepository
            .findById(id).populate({
                path: "video",
                select: "_id start_time end_time url",
            })
            .lean();
        if (!detection) {
            throw new NotFoundError("Sample type not found");
        }
        return detection;
    };
}
