import { ClientSession, Document, PopulateOptions, Types, UpdateQuery } from "mongoose";
import { ICamera } from "../interfaces/camera.interface";
import { CameraModel } from "../models/camera.model";
import { BaseRepository } from "./base.repository";
import { IWorkstation } from "../interfaces/workstation.interface";

export class CameraRepository extends BaseRepository<ICamera> {
    constructor() {
        super(CameraModel);
    }

    findCameraByCode(camera_code: string) {
        return CameraModel.findOne({ camera_code });
    }

    findCameraByName(camera_name: string) {
        return CameraModel.findOne({ camera_name });
    }

    findCameraByTcpIp(ip_address: string) {
        return CameraModel.findOne({
            $or: [
                { "ip_address": ip_address },
            ],
        });
    }

    updateByCode(
        id: string,
        update: UpdateQuery<ICamera>,
        session?: ClientSession
    ) {
        return CameraModel.findByIdAndUpdate(id, update, {
            new: true,
            session,
        }).exec();
    }
}
